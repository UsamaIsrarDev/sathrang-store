import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { HealthService } from './health.service';

function createService(queryRaw: jest.Mock) {
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  return new HealthService(prisma);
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
});
