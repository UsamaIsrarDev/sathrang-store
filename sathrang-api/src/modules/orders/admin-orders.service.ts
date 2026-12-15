import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Paginated } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailQueueService } from '../mail/mail-queue.service';
import { PaymentsService } from '../payments/payments.service';
import { buildOrderWhere } from './admin-order-filters';
import {
  toAdminDetail,
  toAdminSummary,
  type AdminOrderDetail,
  type AdminOrderSummary,
} from './admin-order-view';
import type { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import type { RefundOrderDto } from './dto/refund-order.dto';
import type { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import type { UpdateOrderTrackingDto } from './dto/update-order-tracking.dto';
import { assertRefundable } from './order-refund-rules';
import { OrdersService } from './orders.service';
import { DEFAULT_NOTE, assertShippingDetails } from './order-status-rules';

const notFound = () => new NotFoundException('Order not found');

const DETAIL = {
  coupon: { select: { code: true } },
  items: {
    select: {
      variantId: true,
      productTitle: true,
      variantTitle: true,
      sku: true,
      unitPriceCents: true,
      quantity: true,
      totalCents: true,
    },
    orderBy: { productTitle: 'asc' },
  },
  payments: {
    select: {
      id: true,
      provider: true,
      status: true,
      amountCents: true,
      currency: true,
      providerRef: true,
      createdAt: true,
    },
  },
  statusHistory: {
    select: {
      status: true,
      note: true,
      createdAt: true,
      actor: {
        select: { id: true, email: true, firstName: true, lastName: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrderInclude;

/** Every order, for the staff who run the shop. */
@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
    private readonly mailQueue: MailQueueService,
  ) {}

  async list(
    query: ListAdminOrdersQueryDto,
  ): Promise<Paginated<AdminOrderSummary>> {
    const { page, limit } = query;
    const where = buildOrderWhere(query);
    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        // The newest first. The id makes the order stable for equal times.
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          items: { select: { quantity: true } },
          payments: { select: { status: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    return new Paginated(rows.map(toAdminSummary), { page, limit, total });
  }

  async get(id: string): Promise<AdminOrderDetail> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: DETAIL,
    });
    if (!order) throw notFound();
    return toAdminDetail(order);
  }

  /**
   * Moves an order to its next status. An order that waits for payment is
   * cancelled the careful way (the payment is stopped first, and when the
   * customer is paying at that moment the answer is `409` and nothing
   * changes). Every other change is checked against the status stored now.
   */
  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actorId: string,
  ): Promise<AdminOrderDetail> {
    const current = await this.prisma.order.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) throw notFound();

    if (dto.status === 'CANCELLED' && current.status === 'PENDING_PAYMENT') {
      // Same input rule as every other change, before anything is touched.
      assertShippingDetails(dto.status, dto);
      const result = await this.payments.cancelUnpaidOrder(
        id,
        dto.note ?? DEFAULT_NOTE.CANCELLED!,
        actorId,
      );
      if (result === 'payment-active') {
        throw new ConflictException({
          error: 'PAYMENT_IN_PROGRESS',
          message:
            'The customer is paying this order right now. Check it again in a moment',
        });
      }
      // `not-waiting`: it was paid or cancelled while we asked, so the normal
      // rules below decide what is still possible.
      if (result === 'cancelled') return this.get(id);
    }

    await this.orders.advance(id, {
      to: dto.status,
      note: dto.note,
      carrier: dto.carrier,
      trackingNumber: dto.trackingNumber,
      actorId,
    });
    // After the change is saved. The customer is told about the shipment only.
    if (dto.status === 'SHIPPED') {
      await this.mailQueue.enqueue({ type: 'order-shipped', orderId: id });
    }
    return this.get(id);
  }

  /** Fixes the carrier or tracking number of a shipped order. */
  async updateTracking(
    id: string,
    dto: UpdateOrderTrackingDto,
    actorId: string,
  ): Promise<AdminOrderDetail> {
    const changeId = await this.orders.correctTracking(id, {
      carrier: dto.carrier,
      trackingNumber: dto.trackingNumber,
      note: dto.note,
      actorId,
    });
    await this.mailQueue.enqueue({
      type: 'tracking-corrected',
      orderId: id,
      changeId,
    });
    return this.get(id);
  }

  /**
   * Gives the customer their money back, in full. Only for an order that can
   * be refunded now (see `order-refund-rules`). The money moves at Stripe
   * first; the order and payment are saved after.
   */
  async refund(
    id: string,
    dto: RefundOrderDto,
    actorId: string,
  ): Promise<AdminOrderDetail> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      select: { status: true, payments: { select: { status: true } } },
    });
    if (!order) throw notFound();
    assertRefundable(order.status, order.payments);

    await this.payments.refundOrder(
      id,
      dto.note ?? 'Refunded by staff',
      actorId,
    );
    return this.get(id);
  }
}
