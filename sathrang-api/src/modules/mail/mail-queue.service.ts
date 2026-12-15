import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import type { QueueConfig } from '../../config/queue.config';
import { redisConnection } from '../../config/redis-connection';
import { jobIdOf, type MailJob } from './mail-jobs';
import { OrderMailService } from './order-mail.service';

export const MAIL_QUEUE = 'mail';

// A mail server that is down for an hour should not lose the email: five
// tries, 30 s apart at first and doubling (30 s, 1 min, 2 min, 4 min).
export const MAIL_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { age: 24 * 3600 },
  removeOnFail: { age: 7 * 24 * 3600 },
} as const;

// How long a request may wait for Redis. BullMQ waits for a connection before it
// adds a job, so without a limit a Redis outage would hold every payment
// webhook until Stripe gives up on it.
export const ENQUEUE_TIMEOUT_MS = 3000;

// How long a shutdown waits for a job that is being sent to finish.
export const CLOSE_TIMEOUT_MS = 10_000;

/**
 * Sends the order emails in the background. With `REDIS_URL` a BullMQ queue
 * keeps them (retried, and not lost when the API restarts) and a worker in
 * this process sends them. Without it (development, tests) the email is sent
 * right away, once.
 *
 * `enqueue` never throws. The order was already saved when it is called, and a
 * failed email must not turn a paid order into an error: the payment webhook
 * would be answered with 500 and Stripe would send it again for nothing.
 */
@Injectable()
export class MailQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailQueueService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly orderMail: OrderMailService,
  ) {}

  onModuleInit(): void {
    const { redisUrl } = this.config.getOrThrow<QueueConfig>('queue');
    if (!redisUrl) return;
    const connection = redisConnection(redisUrl);

    // Without the offline queue, adding while Redis is down fails at once
    // instead of waiting for it, so a webhook never hangs on the queue.
    this.queue = new Queue(MAIL_QUEUE, {
      connection: { ...connection, enableOfflineQueue: false },
      defaultJobOptions: MAIL_JOB_OPTIONS,
    });
    this.queue.on('error', (error) =>
      this.logger.error(`Mail queue: ${error.message}`),
    );

    this.worker = new Worker<MailJob>(
      MAIL_QUEUE,
      (job) => this.orderMail.process(job.data),
      { connection, concurrency: 5 },
    );
    this.worker.on('error', (error) =>
      this.logger.error(`Mail worker: ${error.message}`),
    );
    this.worker.on('failed', (job, error) => {
      if (!job) return;
      const last = job.attemptsMade >= (job.opts.attempts ?? 1);
      const text = `${job.data.type} for order ${job.data.orderId} failed (try ${job.attemptsMade}): ${error.message}`;
      if (last) this.logger.error(`${text}. No more tries`);
      else this.logger.warn(text);
    });
  }

  async onModuleDestroy(): Promise<void> {
    // A worker that cannot reach Redis never finishes closing, which would
    // hold the shutdown until the host kills the process.
    try {
      await withTimeout(
        Promise.all([this.worker?.close(), this.queue?.close()]),
        CLOSE_TIMEOUT_MS,
      );
    } catch (error) {
      this.logger.warn(
        `Mail queue did not close cleanly: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async enqueue(job: MailJob): Promise<void> {
    try {
      if (this.queue) {
        await withTimeout(
          this.queue.add(job.type, job, { jobId: jobIdOf(job) }),
          ENQUEUE_TIMEOUT_MS,
        );
      } else {
        await this.orderMail.process(job);
      }
    } catch (error) {
      this.logger.error(
        `${job.type} for order ${job.orderId} was not sent: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

/** Rejects when the work takes longer than `ms`. The work itself is not stopped. */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer within ${ms} ms`)),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
