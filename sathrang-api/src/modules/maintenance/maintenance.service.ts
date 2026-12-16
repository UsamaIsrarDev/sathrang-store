import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/app.config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BATCH_SIZE,
  cutoffBefore,
  GUEST_CART_UNTOUCHED_DAYS,
  MAX_BATCHES,
  RESET_TOKEN_KEPT_AFTER_EXPIRY_DAYS,
  SESSION_KEPT_AFTER_EXPIRY_DAYS,
} from './maintenance-rules';

export const RUN_EVERY_MS = 6 * 60 * 60 * 1000;
// The first run waits, so it never slows down the start of the API.
export const FIRST_RUN_AFTER_MS = 60_000;

/**
 * Deletes rows that nobody can use any more.
 *
 * Like the order expiry sweep it works on the database, not on a queue: it
 * keeps working when Redis is down, nothing is lost by a restart, and two API
 * processes can run it at once because a row that is already gone is simply
 * not found by the other process.
 */
@Injectable()
export class MaintenanceService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(MaintenanceService.name);
  private timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    // Tests call `tick` themselves, at the moment they choose.
    if (this.config.getOrThrow<AppConfig>('app').nodeEnv === 'test') return;
    this.timers = [
      setTimeout(() => void this.tick(), FIRST_RUN_AFTER_MS),
      setInterval(() => void this.tick(), RUN_EVERY_MS),
    ];
    // A pending timer must not keep the process alive when it should stop.
    for (const timer of this.timers) timer.unref();
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  /**
   * One scheduled run. It never throws and never overlaps itself, and a
   * failure in one kind of row does not stop the others.
   */
  async tick(now: Date = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.attempt('expired sessions', () => this.purgeSessions(now));
      await this.attempt('expired password reset tokens', () =>
        this.purgeResetTokens(now),
      );
      await this.attempt('abandoned guest carts', () =>
        this.purgeGuestCarts(now),
      );
    } finally {
      this.running = false;
    }
  }

  /** Deletes sessions that expired more than a week ago. Returns how many. */
  async purgeSessions(now: Date = new Date()): Promise<number> {
    const expiresAt = {
      lt: cutoffBefore(now, SESSION_KEPT_AFTER_EXPIRY_DAYS),
    };
    return this.inBatches(
      async (take) =>
        (
          await this.prisma.session.findMany({
            where: { expiresAt },
            select: { id: true },
            take,
          })
        ).map((row) => row.id),
      async (ids) =>
        (
          await this.prisma.session.deleteMany({
            where: { id: { in: ids }, expiresAt },
          })
        ).count,
    );
  }

  /** Deletes reset tokens that expired more than a day ago. Returns how many. */
  async purgeResetTokens(now: Date = new Date()): Promise<number> {
    const expiresAt = {
      lt: cutoffBefore(now, RESET_TOKEN_KEPT_AFTER_EXPIRY_DAYS),
    };
    return this.inBatches(
      async (take) =>
        (
          await this.prisma.passwordResetToken.findMany({
            where: { expiresAt },
            select: { id: true },
            take,
          })
        ).map((row) => row.id),
      async (ids) =>
        (
          await this.prisma.passwordResetToken.deleteMany({
            where: { id: { in: ids }, expiresAt },
          })
        ).count,
    );
  }

  /**
   * Deletes guest carts that nobody touched for 30 days. Returns how many.
   *
   * The age of a cart is not `Cart.updatedAt` alone: adding or changing a line
   * only changes the `CartItem`, so a cart that is in use would look old.
   * Its lines are deleted with it (`onDelete: Cascade`). A cart of a customer
   * is never deleted, whatever its age.
   */
  async purgeGuestCarts(now: Date = new Date()): Promise<number> {
    const since = cutoffBefore(now, GUEST_CART_UNTOUCHED_DAYS);
    const untouched = {
      userId: null,
      updatedAt: { lt: since },
      items: { none: { updatedAt: { gte: since } } },
    };
    return this.inBatches(
      async (take) =>
        (
          await this.prisma.cart.findMany({
            where: untouched,
            select: { id: true },
            take,
          })
        ).map((row) => row.id),
      // The condition is checked again by this statement, so a cart that got a
      // new line after the search is left alone.
      async (ids) =>
        (
          await this.prisma.cart.deleteMany({
            where: { id: { in: ids }, ...untouched },
          })
        ).count,
    );
  }

  /**
   * Finds ids and deletes them, a batch at a time. The delete repeats the
   * condition of the search, so a row that changed in between is left alone.
   */
  private async inBatches(
    findIds: (take: number) => Promise<string[]>,
    deleteIds: (ids: string[]) => Promise<number>,
  ): Promise<number> {
    let deleted = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const ids = await findIds(BATCH_SIZE);
      if (ids.length === 0) break;
      deleted += await deleteIds(ids);
      if (ids.length < BATCH_SIZE) break;
    }
    return deleted;
  }

  private async attempt(
    what: string,
    run: () => Promise<number>,
  ): Promise<void> {
    try {
      const deleted = await run();
      if (deleted > 0) this.logger.log(`Deleted ${deleted} ${what}`);
    } catch (error) {
      this.logger.error(
        `Cleaning ${what} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
