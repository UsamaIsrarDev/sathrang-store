import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import {
  CLOSE_TIMEOUT_MS,
  ENQUEUE_TIMEOUT_MS,
  MAIL_JOB_OPTIONS,
  MailQueueService,
} from './mail-queue.service';
import type { OrderMailService } from './order-mail.service';

jest.mock('bullmq', () => ({
  Queue: jest.fn(),
  Worker: jest.fn(),
}));

const QueueMock = Queue as unknown as jest.Mock;
const WorkerMock = Worker as unknown as jest.Mock;

const paid = { type: 'order-paid', orderId: 'o1' } as const;

describe('MailQueueService', () => {
  const orderMail = { process: jest.fn() };
  const queue = { add: jest.fn(), on: jest.fn(), close: jest.fn() };
  const worker = { on: jest.fn(), close: jest.fn() };
  let errors: jest.SpyInstance;

  function serviceWith(redisUrl?: string): MailQueueService {
    return new MailQueueService(
      { getOrThrow: () => ({ redisUrl }) } as unknown as ConfigService,
      orderMail as unknown as OrderMailService,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    errors = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    QueueMock.mockReturnValue(queue);
    WorkerMock.mockReturnValue(worker);
    orderMail.process.mockResolvedValue(undefined);
    queue.add.mockResolvedValue({});
  });

  describe('without Redis', () => {
    it('sends the email at once and creates no queue', async () => {
      const service = serviceWith();
      service.onModuleInit();
      await service.enqueue(paid);
      expect(QueueMock).not.toHaveBeenCalled();
      expect(WorkerMock).not.toHaveBeenCalled();
      expect(orderMail.process).toHaveBeenCalledWith(paid);
    });

    it('logs a failure and does not throw', async () => {
      orderMail.process.mockRejectedValue(new Error('SMTP down'));
      const service = serviceWith();
      await expect(service.enqueue(paid)).resolves.toBeUndefined();
      expect(errors).toHaveBeenCalledWith(
        expect.stringContaining(
          'order-paid for order o1 was not sent: SMTP down',
        ),
      );
    });
  });

  describe('with Redis', () => {
    const url = 'redis://:secret@cache.internal:6380/3';

    it('connects both sides with parsed options, never the URL', () => {
      serviceWith(url).onModuleInit();
      const connection = {
        host: 'cache.internal',
        port: 6380,
        password: 'secret',
        db: 3,
      };
      expect(QueueMock).toHaveBeenCalledWith(
        'mail',
        expect.objectContaining({
          connection: { ...connection, enableOfflineQueue: false },
        }),
      );
      expect(WorkerMock).toHaveBeenCalledWith(
        'mail',
        expect.any(Function),
        expect.objectContaining({ connection }),
      );
    });

    it('adds a job with one id per email, with retries', async () => {
      const service = serviceWith(url);
      service.onModuleInit();
      await service.enqueue(paid);
      expect(queue.add).toHaveBeenCalledWith('order-paid', paid, {
        jobId: 'order-paid-o1',
      });
      expect(QueueMock.mock.calls[0][1].defaultJobOptions).toEqual(
        MAIL_JOB_OPTIONS,
      );
      expect(MAIL_JOB_OPTIONS.attempts).toBeGreaterThan(1);
      expect(orderMail.process).not.toHaveBeenCalled();
    });

    it('has the worker send the job data', async () => {
      serviceWith(url).onModuleInit();
      const handler = WorkerMock.mock.calls[0][1] as (job: {
        data: unknown;
      }) => Promise<void>;
      await handler({ data: paid });
      expect(orderMail.process).toHaveBeenCalledWith(paid);
    });

    it('logs and does not throw when Redis is down', async () => {
      queue.add.mockRejectedValue(new Error('Stream is not writeable'));
      const service = serviceWith(url);
      service.onModuleInit();
      await expect(service.enqueue(paid)).resolves.toBeUndefined();
      expect(errors).toHaveBeenCalledWith(
        expect.stringContaining('Stream is not writeable'),
      );
      expect(orderMail.process).not.toHaveBeenCalled();
    });

    it('gives up after a few seconds when Redis does not answer', async () => {
      jest.useFakeTimers();
      try {
        queue.add.mockReturnValue(new Promise(() => undefined));
        const service = serviceWith(url);
        service.onModuleInit();
        const done = service.enqueue(paid);
        await jest.advanceTimersByTimeAsync(ENQUEUE_TIMEOUT_MS);
        await expect(done).resolves.toBeUndefined();
        expect(errors).toHaveBeenCalledWith(
          expect.stringContaining('No answer within'),
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('logs a Redis error instead of crashing the process', () => {
      serviceWith(url).onModuleInit();
      const onError = queue.on.mock.calls.find(
        ([name]) => name === 'error',
      )![1];
      expect(() => onError(new Error('ECONNREFUSED'))).not.toThrow();
      expect(errors).toHaveBeenCalledWith(
        expect.stringContaining('ECONNREFUSED'),
      );
    });

    it('closes the worker and the queue on shutdown', async () => {
      const service = serviceWith(url);
      service.onModuleInit();
      await service.onModuleDestroy();
      expect(worker.close).toHaveBeenCalled();
      expect(queue.close).toHaveBeenCalled();
    });
  });

  it('does not hold the shutdown when the worker cannot close', async () => {
    jest.useFakeTimers();
    try {
      QueueMock.mockReturnValue(queue);
      worker.close.mockReturnValue(new Promise(() => undefined));
      const warnings = jest.spyOn(Logger.prototype, 'warn');
      const service = serviceWith('redis://cache:6379');
      service.onModuleInit();
      const done = service.onModuleDestroy();
      await jest.advanceTimersByTimeAsync(CLOSE_TIMEOUT_MS);
      await expect(done).resolves.toBeUndefined();
      expect(warnings).toHaveBeenCalledWith(
        expect.stringContaining('did not close cleanly'),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('shuts down quietly when there was no Redis', async () => {
    await expect(serviceWith().onModuleDestroy()).resolves.toBeUndefined();
  });
});
