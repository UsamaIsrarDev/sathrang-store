import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/app.config';
import type { OrdersConfig } from '../../config/orders.config';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from './payments.service';

const SWEEP_EVERY_MS = 60_000;
const BATCH_SIZE = 50;
// One sweep handles at most this many batches, so a long backlog cannot keep
// the process busy; the next sweep continues.
const MAX_BATCHES = 20;

/**
 * Cancels orders that were not paid in time, and returns their stock.
 *
 * It looks in the database, not in a queue of timers, on purpose: an order
 * that waits for payment is already a row, so nothing can be lost by a restart,
 * and two API processes can run it at once because cancelling takes the order
 * lock and does nothing for an order that is no longer waiting.
 */
@Injectable()
export class OrderExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(OrderExpiryService.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    // Tests call `expireUnpaid` themselves, at the moment they choose.
    if (this.config.getOrThrow<AppConfig>('app').nodeEnv === 'test') return;
    this.timer = setInterval(() => void this.tick(), SWEEP_EVERY_MS);
    // A pending timer must not keep the process alive when it should stop.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** One scheduled sweep. It never throws and never overlaps itself. */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const expired = await this.expireUnpaid();
      if (expired > 0) this.logger.log(`Cancelled ${expired} unpaid orders`);
    } catch (error) {
      this.logger.error(
        `Expiry sweep failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }

  /** Cancels every order that has waited too long. Returns how many. */
  async expireUnpaid(now: Date = new Date()): Promise<number> {
    const { expiryMinutes } = this.config.getOrThrow<OrdersConfig>('orders');
    const cutoff = new Date(now.getTime() - expiryMinutes * 60_000);
    // Orders that could not be cancelled in this sweep (Stripe was down). They
    // are left out of the next batches, so they cannot block the ones behind
    // them, and are tried again by the next sweep.
    const skipped: string[] = [];
    let expired = 0;

    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const due = await this.prisma.order.findMany({
        where: {
          status: 'PENDING_PAYMENT',
          placedAt: { lt: cutoff },
          id: { notIn: skipped },
        },
        orderBy: { placedAt: 'asc' },
        take: BATCH_SIZE,
        select: {
          id: true,
          number: true,
          // A failed attempt can still be retried by the customer, so its
          // payment must be cancelled too.
          payments: {
            where: {
              status: { in: ['PENDING', 'FAILED'] },
              providerRef: { not: null },
            },
            select: { providerRef: true },
          },
        },
      });
      if (due.length === 0) break;

      for (const order of due) {
        try {
          if (await this.expire(order, expiryMinutes)) expired += 1;
          else skipped.push(order.id);
        } catch (error) {
          skipped.push(order.id);
          this.logger.error(
            `Order ${order.number} could not be expired: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }
    return expired;
  }

  private async expire(
    order: {
      id: string;
      number: number;
      payments: { providerRef: string | null }[];
    },
    minutes: number,
  ): Promise<boolean> {
    // Stop the payment first. If the customer is paying at this very moment,
    // Stripe refuses to cancel it: the order is left alone and the webhook
    // will mark it paid, instead of cancelling an order that is being paid.
    for (const { providerRef } of order.payments) {
      if (providerRef && !(await this.payments.cancel(providerRef))) {
        this.logger.warn(
          `Order ${order.number} not expired: its payment could not be cancelled`,
        );
        return false;
      }
    }
    const released = await this.orders.releaseUnpaid(
      order.id,
      `Not paid within ${minutes} minutes`,
    );
    return released !== null;
  }
}
