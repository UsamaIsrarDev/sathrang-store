import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { PrismaService } from '../../prisma/prisma.service';
import { HealthService, REDIS_TIMEOUT_MS } from './health.service';

jest.mock('ioredis', () => ({ Redis: jest.fn() }));

const RedisMock = Redis as unknown as jest.Mock;

function createService(queryRaw: jest.Mock, redisUrl?: string) {
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  const config = {
    getOrThrow: () => ({ redisUrl }),
  } as unknown as ConfigService;
  const service = new HealthService(prisma, config);
  service.onModuleInit();
  return service;
}

describe('HealthService', () => {
  beforeEach(() => {
    // Keep the expected warnings out of the test output.
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('reports up when the database answers', async () => {
    const queryRaw = jest.fn().mockResolvedValue([{ '?column?': 1 }]);

    await expect(createService(queryRaw).checkDatabase()).resolves.toBe('up');
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('reports down when the query fails', async () => {
    const queryRaw = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(createService(queryRaw).checkDatabase()).resolves.toBe('down');
  });

  it('reports down when the database does not answer in time', async () => {
    jest.useFakeTimers();
    const queryRaw = jest.fn().mockReturnValue(new Promise(() => undefined));

    const result = createService(queryRaw).checkDatabase();
    await jest.advanceTimersByTimeAsync(2000);

    await expect(result).resolves.toBe('down');
  });

  it('does not log the error message, which could hold the password', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn');
    const queryRaw = jest
      .fn()
      .mockRejectedValue(new Error('bad url postgresql://u:secret-pass@host'));

    await createService(queryRaw).checkDatabase();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain('secret-pass');
  });

  describe('checkRedis', () => {
    const redis = { ping: jest.fn(), on: jest.fn(), disconnect: jest.fn() };
    const url = 'redis://:secret-pass@localhost:6379';
    const database = jest.fn();

    beforeEach(() => {
      RedisMock.mockReset().mockReturnValue(redis);
      redis.ping.mockReset().mockResolvedValue('PONG');
    });

    it('is disabled without REDIS_URL and creates no client', async () => {
      await expect(createService(database).checkRedis()).resolves.toBe(
        'disabled',
      );
      expect(RedisMock).not.toHaveBeenCalled();
    });

    it('reports up when Redis answers PONG', async () => {
      await expect(createService(database, url).checkRedis()).resolves.toBe(
        'up',
      );
    });

    it('does not queue commands while Redis is down', () => {
      createService(database, url);

      expect(RedisMock).toHaveBeenCalledWith(
        expect.objectContaining({
          host: 'localhost',
          enableOfflineQueue: false,
        }),
      );
    });

    it('reports down when the ping fails', async () => {
      redis.ping.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(createService(database, url).checkRedis()).resolves.toBe(
        'down',
      );
    });

    it('reports down on an answer that is not PONG', async () => {
      redis.ping.mockResolvedValue('LOADING');

      await expect(createService(database, url).checkRedis()).resolves.toBe(
        'down',
      );
    });

    it('reports down when Redis does not answer in time', async () => {
      jest.useFakeTimers();
      redis.ping.mockReturnValue(new Promise(() => undefined));

      const result = createService(database, url).checkRedis();
      await jest.advanceTimersByTimeAsync(REDIS_TIMEOUT_MS);

      await expect(result).resolves.toBe('down');
    });

    it('does not log the error message, which could hold the password', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn');
      redis.ping.mockRejectedValue(new Error(`bad url ${url}`));

      await createService(database, url).checkRedis();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).not.toContain('secret-pass');
    });

    it('closes the client on shutdown', async () => {
      await createService(database, url).onModuleDestroy();

      expect(redis.disconnect).toHaveBeenCalledTimes(1);
    });
  });
});
