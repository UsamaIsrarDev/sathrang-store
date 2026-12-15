import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { OrderStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_NOTE,
  assertShippingDetails,
  assertTransition,
  correctedTracking,
  returnsStockOnCancel,
  trackingNote,
} from './order-status-rules';

type Tx = Prisma.TransactionClient;

/** An order row, locked until the transaction ends. */
export interface LockedOrder {
  id: string;
  number: number;
  status: Prisma.OrderGetPayload<object>['status'];
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Locks the order. Everything that changes an order (a payment webhook, a
   * cancellation) takes this lock first, so two of them never act on the same
   * order at once, and the second one sees what the first one did.
   */
  async lock(tx: Tx, orderId: string): Promise<LockedOrder | null> {
    await tx.$queryRaw`
      SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
    return tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, number: true, status: true },
    });
  }

  /** The payment arrived: the order is paid. */
  async markPaid(tx: Tx, orderId: string): Promise<void> {
    await this.setStatus(tx, orderId, 'PAID', 'Payment received');
  }

  async markRefunded(
    tx: Tx,
    orderId: string,
    note = 'Payment refunded',
    actorId?: string,
  ): Promise<void> {
    await this.setStatus(tx, orderId, 'REFUNDED', note, actorId);
  }

  /**
   * The money of a cancelled order went back, which does not change the order:
   * it stays cancelled. The history still gets a row with the order's own
   * status, so the refund (and who made it) is not lost.
   */
  async recordRefundOnCancelled(
    tx: Tx,
    orderId: string,
    note: string,
    actorId?: string,
  ): Promise<void> {
    await tx.orderStatusHistory.create({
      data: { orderId, status: 'CANCELLED', note, ...(actorId && { actorId }) },
    });
  }

  /**
   * Cancels an order that was never paid and gives back everything it took:
   * the stock (with a `RESERVATION_RELEASE` movement), the coupon use, and the
   * payment (marked `FAILED`). It does nothing for an order that is no longer
   * waiting for payment, so a late or repeated call is harmless.
   *
   * `actorId` is the customer or staff member who asked for it; the expiry
   * job and a failed payment start have none.
   *
   * Returns the variants and quantities that were put back, or `null` when
   * there was nothing to cancel. The expiry job and the customer's cancel use
   * this too.
   */
  async releaseUnpaid(
    orderId: string,
    note: string,
    actorId?: string,
  ): Promise<{ variantId: string; quantity: number }[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, orderId);
      if (order?.status !== 'PENDING_PAYMENT') return null;

      const returned = await this.giveBackStock(
        tx,
        order,
        'RESERVATION_RELEASE',
      );
      await this.giveBackCoupon(tx, orderId);

      await tx.payment.updateMany({
        where: { orderId, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      await this.setStatus(tx, orderId, 'CANCELLED', note, actorId);
      this.logger.log(`Order ${order.number} cancelled: ${note}`);
      return returned;
    });
  }

  /**
   * Staff moves an order along its flow (see `order-status-rules`). The order
   * is locked first and the rules are checked against what is stored now, so
   * two staff members, or staff and a webhook, never act on an old status.
   * Cancelling a paid order puts its stock and coupon use back (a `RETURN`
   * movement with the staff member's id); the money is refunded in Stripe.
   * An order that waits for payment is cancelled with `cancelUnpaidOrder`
   * instead, because the payment has to be stopped first.
   */
  async advance(
    orderId: string,
    change: {
      to: OrderStatus;
      note?: string;
      carrier?: string;
      trackingNumber?: string;
      actorId: string;
    },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, orderId);
      if (!order) throw new NotFoundException('Order not found');
      assertTransition(order.status, change.to);
      if (order.status === 'PENDING_PAYMENT') {
        throw new Error('A waiting order is cancelled with cancelUnpaidOrder');
      }

      const stored = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { carrier: true, trackingNumber: true },
      });
      assertShippingDetails(change.to, change, stored);

      if (change.to === 'CANCELLED' && returnsStockOnCancel(order.status)) {
        await this.giveBackStock(tx, order, 'RETURN', change.actorId);
        await this.giveBackCoupon(tx, orderId);
        const captured = await tx.payment.findMany({
          where: { orderId, status: 'CAPTURED' },
          select: { providerRef: true },
        });
        if (captured.length > 0) {
          this.logger.warn(
            `Order ${order.number} was cancelled after payment: refund it in Stripe (${captured
              .map((payment) => payment.providerRef)
              .join(', ')})`,
          );
        }
      }

      await tx.order.update({
        where: { id: orderId },
        data: {
          status: change.to,
          ...(change.to === 'SHIPPED' && {
            carrier: change.carrier ?? stored.carrier,
            trackingNumber: change.trackingNumber ?? stored.trackingNumber,
          }),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: change.to,
          note: change.note ?? DEFAULT_NOTE[change.to] ?? null,
          actorId: change.actorId,
        },
      });
    });
  }

  /**
   * Staff fix the carrier or tracking number of an order that is shipped. The
   * status stays as it is. The history gets a row with that same status, the
   * old and the new details, and who changed them. The order is locked first,
   * so the details are compared with what is stored now. Returns the id of
   * that history row, which identifies the correction.
   */
  async correctTracking(
    orderId: string,
    change: {
      carrier?: string;
      trackingNumber?: string;
      note?: string;
      actorId: string;
    },
  ): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, orderId);
      if (!order) throw new NotFoundException('Order not found');
      const stored = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { carrier: true, trackingNumber: true },
      });
      const next = correctedTracking(order.status, change, stored);
      await tx.order.update({ where: { id: orderId }, data: next });
      const row = await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: order.status,
          note: trackingNote(stored, next, change.note),
          actorId: change.actorId,
        },
        select: { id: true },
      });
      return row.id;
    });
  }

  /** Adds the order's items back to their variants, with a movement each. */
  private async giveBackStock(
    tx: Tx,
    order: LockedOrder,
    type: 'RESERVATION_RELEASE' | 'RETURN',
    actorId?: string,
  ): Promise<{ variantId: string; quantity: number }[]> {
    const items = await tx.orderItem.findMany({
      where: { orderId: order.id, variantId: { not: null } },
      select: { variantId: true, quantity: true },
      // A fixed order, like checkout, so two releases never wait for each
      // other's rows.
      orderBy: { variantId: 'asc' },
    });
    const returned: { variantId: string; quantity: number }[] = [];
    for (const item of items) {
      // `variantId` is null only if the variant was deleted: nothing to give
      // back to. The filter above already leaves those out.
      const variantId = item.variantId!;
      await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "stock" = "stock" + ${item.quantity}, "updatedAt" = now()
        WHERE "id" = ${variantId}::uuid`;
      returned.push({ variantId, quantity: item.quantity });
    }
    await tx.stockMovement.createMany({
      data: returned.map(({ variantId, quantity }) => ({
        variantId,
        type,
        quantity,
        note: `Order ${order.number} cancelled`,
        orderId: order.id,
        ...(actorId && { userId: actorId }),
      })),
    });
    return returned;
  }

  /** A cancelled order no longer uses its coupon. */
  private async giveBackCoupon(tx: Tx, orderId: string): Promise<void> {
    const placed = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { couponId: true },
    });
    if (placed.couponId) {
      // Never below zero, whatever happened to the counter meanwhile.
      await tx.$executeRaw`
        UPDATE "Coupon"
        SET "usedCount" = GREATEST("usedCount" - 1, 0), "updatedAt" = now()
        WHERE "id" = ${placed.couponId}::uuid`;
    }
  }

  private async setStatus(
    tx: Tx,
    orderId: string,
    status: 'PAID' | 'REFUNDED' | 'CANCELLED',
    note: string,
    actorId?: string,
  ): Promise<void> {
    await tx.order.update({ where: { id: orderId }, data: { status } });
    await tx.orderStatusHistory.create({
      data: { orderId, status, note, ...(actorId && { actorId }) },
    });
  }
}
