import type { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { redisConnection } from '../src/config/redis-connection';
import {
  MAIL_QUEUE,
  MailQueueService,
} from '../src/modules/mail/mail-queue.service';
import type { MailJob } from '../src/modules/mail/mail-jobs';
import type { OrderMailService } from '../src/modules/mail/order-mail.service';

// A real Redis (docker compose up -d, or the CI service). It uses database 15,
// so it never touches the jobs of a developer's own database 0.
const REDIS_URL = process.env.REDIS_TEST_URL ?? 'redis://localhost:6379/15';

const paid: MailJob = { type: 'order-paid', orderId: 'order-1' };

async function waitFor(check: () => boolean, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out waiting for the job');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe('Mail queue (real Redis)', () => {
  const process = jest.fn<Promise<void>, [MailJob]>();
  let service: MailQueueService;
  let inspect: Queue;

  beforeAll(() => {
    // `enableOfflineQueue: false` makes a missing Redis fail fast here too.
    inspect = new Queue(MAIL_QUEUE, {
      connection: redisConnection(REDIS_URL),
    });
  });

  beforeEach(async () => {
    process.mockReset();
    process.mockResolvedValue(undefined);
    await inspect.obliterate({ force: true });
    service = new MailQueueService(
      {
        getOrThrow: () => ({ redisUrl: REDIS_URL }),
      } as unknown as ConfigService,
      { process } as unknown as OrderMailService,
    );
    service.onModuleInit();
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  afterAll(async () => {
    await inspect.obliterate({ force: true });
    await inspect.close();
  });

  it('hands the job to the worker', async () => {
    await service.enqueue(paid);
    await waitFor(() => process.mock.calls.length > 0);
    expect(process).toHaveBeenCalledWith(paid);
  });

  it('keeps one job when the same email is asked for twice', async () => {
    await service.enqueue(paid);
    await service.enqueue(paid);
    await waitFor(() => process.mock.calls.length > 0);
    // Give a second job time to show up if there were one.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(process).toHaveBeenCalledTimes(1);
  });

  it('sends different emails for different jobs', async () => {
    await service.enqueue(paid);
    await service.enqueue({ type: 'order-shipped', orderId: 'order-1' });
    await waitFor(() => process.mock.calls.length >= 2);
    expect(process.mock.calls.map(([job]) => job.type).sort()).toEqual([
      'order-paid',
      'order-shipped',
    ]);
  });

  it('keeps a job whose email failed, to try again later', async () => {
    process.mockRejectedValue(new Error('SMTP down'));
    await service.enqueue(paid);
    await waitFor(() => process.mock.calls.length > 0);
    const delayed = await waitForCount(inspect, 'delayed', 1);
    expect(delayed).toBe(1);
    const [job] = await inspect.getDelayed();
    expect(job!.attemptsMade).toBe(1);
    expect(job!.opts.attempts).toBe(5);
  });
});

async function waitForCount(
  queue: Queue,
  state: 'delayed',
  count: number,
): Promise<number> {
  const end = Date.now() + 10_000;
  for (;;) {
    const jobs = await queue.getJobCounts(state);
    if ((jobs[state] ?? 0) >= count || Date.now() > end)
      return jobs[state] ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
