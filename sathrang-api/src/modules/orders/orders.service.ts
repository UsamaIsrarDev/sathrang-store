import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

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

  async markRefunded(tx: Tx, orderId: string): Promise<void> {
    await this.setStatus(tx, orderId, 'REFUNDED', 'Payment refunded');
  }

  /**
   * Cancels an order that was never paid and gives back everything it took:
   * the stock (with a `RESERVATION_RELEASE` movement), the coupon use, and the
   * payment (marked `FAILED`). It does nothing for an order that is no longer
   * waiting for payment, so a late or repeated call is harmless.
   *
   * Returns the variants and quantities that were put back, or `null` when
   * there was nothing to cancel. The expiry job and the customer's cancel use
   * this too.
   */
  async releaseUnpaid(
    orderId: string,
    note: string,
  ): Promise<{ variantId: string; quantity: number }[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, orderId);
      if (order?.status !== 'PENDING_PAYMENT') return null;

      const items = await tx.orderItem.findMany({
        where: { orderId, variantId: { not: null } },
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
          type: 'RESERVATION_RELEASE' as const,
          quantity,
          note: `Order ${order.number} cancelled`,
          orderId,
        })),
      });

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

      await tx.payment.updateMany({
        where: { orderId, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      await this.setStatus(tx, orderId, 'CANCELLED', note);
      this.logger.log(`Order ${order.number} cancelled: ${note}`);
      return returned;
    });
  }

  private async setStatus(
    tx: Tx,
    orderId: string,
    status: 'PAID' | 'REFUNDED' | 'CANCELLED',
    note: string,
  ): Promise<void> {
    await tx.order.update({ where: { id: orderId }, data: { status } });
    await tx.orderStatusHistory.create({ data: { orderId, status, note } });
  }
}
