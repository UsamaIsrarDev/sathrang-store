import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { QueueConfig } from '../../config/queue.config';
import { redisConnection } from '../../config/redis-connection';
import { PrismaService } from '../../prisma/prisma.service';

export type ServiceState = 'up' | 'down';

/** Redis is optional in development, so it can also be `disabled`. */
export type OptionalServiceState = ServiceState | 'disabled';

// A stopped or unreachable service must answer "down" quickly,
// not keep the health request hanging until the monitor gives up.
const DATABASE_TIMEOUT_MS = 2000;
export const REDIS_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HealthService.name);
  private redis: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const { redisUrl } = this.config.getOrThrow<QueueConfig>('queue');
    if (!redisUrl) return;

    // This client is only for the health check, so the mail queue and the
    // check cannot slow each other down. Without the offline queue a command
    // sent while Redis is down fails at once instead of piling up per poll.
    this.redis = new Redis({
      ...redisConnection(redisUrl),
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: REDIS_TIMEOUT_MS,
    });
    // ioredis keeps reconnecting by itself. The check below reports the
    // state, so the error event only has to be handled, not logged each time.
    this.redis.on('error', () => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    // `disconnect` closes at once. `quit` would wait for a Redis that is down.
    this.redis?.disconnect();
  }

  /**
   * Asks PostgreSQL for `SELECT 1`. Never throws: any error or timeout is
   * reported as `down`, so the health endpoint can always answer.
   */
  async checkDatabase(): Promise<ServiceState> {
    return this.probe(
      'Database',
      () => this.prisma.$queryRaw`SELECT 1`,
      DATABASE_TIMEOUT_MS,
      () => true,
    );
  }

  /**
   * Sends `PING` to Redis. `disabled` when `REDIS_URL` is not set (development
   * and tests), where nothing uses Redis. Never throws, like `checkDatabase`.
   */
  async checkRedis(): Promise<OptionalServiceState> {
    const redis = this.redis;
    if (!redis) return 'disabled';
    return this.probe(
      'Redis',
      () => redis.ping(),
      REDIS_TIMEOUT_MS,
      (answer) => answer === 'PONG',
    );
  }

  private async probe(
    name: string,
    run: () => Promise<unknown>,
    timeoutMs: number,
    isHealthy: (answer: unknown) => boolean,
  ): Promise<ServiceState> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${name} check timed out`)),
        timeoutMs,
      );
    });

    try {
      const answer = await Promise.race([run(), timeout]);
      if (isHealthy(answer)) return 'up';
      this.logger.warn(`${name} check failed (unexpected answer)`);
      return 'down';
    } catch (error) {
      // Only the error type and code are logged. Error messages can contain
      // connection details, and DATABASE_URL and REDIS_URL hold passwords.
      const code = (error as { code?: unknown }).code;
      const type = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(
        `${name} check failed (${type}${typeof code === 'string' ? `, ${code}` : ''})`,
      );
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
