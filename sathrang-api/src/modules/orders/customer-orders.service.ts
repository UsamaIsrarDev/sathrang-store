import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Paginated } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import type { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import {
  isCancellable,
  toDetail,
  toSummary,
  type OrderDetail,
  type OrderSummary,
} from './order-view';

// Someone else's order is simply not found, like a saved address.
const orderNotFound = () => new NotFoundException('Order not found');

const DETAIL = {
  items: {
    select: {
      productTitle: true,
      variantTitle: true,
      sku: true,
      unitPriceCents: true,
      quantity: true,
      totalCents: true,
    },
    orderBy: { productTitle: 'asc' },
  },
  payments: { select: { provider: true, status: true, createdAt: true } },
  statusHistory: {
    select: { status: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrderInclude;

/** A logged-in customer's own orders. */
@Injectable()
export class CustomerOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async list(
    userId: string,
    { status, page, limit }: ListOrdersQueryDto,
  ): Promise<Paginated<OrderSummary>> {
    const where: Prisma.OrderWhereInput = { userId, ...(status && { status }) };
    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        // The newest first. The id makes the order stable for equal times, so
        // a page never repeats or skips an order.
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { items: { select: { quantity: true } } },
      }),
      this.prisma.order.count({ where }),
    ]);
    return new Paginated(rows.map(toSummary), { page, limit, total });
  }

  async get(userId: string, number: number): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({
      where: { number, userId },
      include: DETAIL,
    });
    if (!order) throw orderNotFound();
    return toDetail(order);
  }

  /**
   * The customer gives up an order that is not paid yet. The payment is
   * stopped first, then the stock and the coupon use come back (the same
   * cancelling as the expiry). Asking twice is fine: an order that is already
   * cancelled is shown as it is. A paid order cannot be cancelled here.
   */
  async cancel(userId: string, number: number): Promise<OrderDetail> {
    const order = await this.get(userId, number);
    if (order.status === 'CANCELLED') return order;
    if (!isCancellable(order.status)) throw notCancellable(order.status);

    const owned = await this.prisma.order.findFirstOrThrow({
      where: { number, userId },
      select: { id: true },
    });
    const result = await this.payments.cancelUnpaidOrder(
      owned.id,
      'Cancelled by the customer',
      userId,
    );
    if (result === 'payment-active') {
      throw new ConflictException({
        error: 'PAYMENT_IN_PROGRESS',
        message:
          'Your payment is being processed. Check the order again in a moment',
      });
    }

    // Read again: it is ours now, or it was paid or cancelled while we asked.
    const now = await this.get(userId, number);
    if (now.status !== 'CANCELLED') throw notCancellable(now.status);
    return now;
  }
}

function notCancellable(status: string) {
  return new UnprocessableEntityException({
    error: 'INVALID_STATUS_TRANSITION',
    message: `An order that is ${status} cannot be cancelled`,
  });
}
