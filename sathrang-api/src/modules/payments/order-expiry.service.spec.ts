import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../prisma/prisma.service';
import type { OrdersService } from '../orders/orders.service';
import { OrderExpiryService } from './order-expiry.service';
import type { PaymentsService } from './payments.service';

function setup(nodeEnv: string) {
  const findMany = jest.fn();
  const service = new OrderExpiryService(
    { order: { findMany } } as unknown as PrismaService,
    {} as OrdersService,
    {} as PaymentsService,
    {
      getOrThrow: (key: string) =>
        key === 'app' ? { nodeEnv } : { expiryMinutes: 30 },
    } as unknown as ConfigService,
  );
  return { service, findMany };
}

describe('OrderExpiryService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('sweeps every minute outside tests, and stops on shutdown', async () => {
    const { service, findMany } = setup('production');
    findMany.mockResolvedValue([]);
    service.onApplicationBootstrap();

    await jest.advanceTimersByTimeAsync(60_000);
    expect(findMany).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(findMany).toHaveBeenCalledTimes(3);

    service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(300_000);
    expect(findMany).toHaveBeenCalledTimes(3);
  });

  it('does not start a timer in a test run', async () => {
    const { service, findMany } = setup('test');
    service.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(300_000);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('asks only for orders waiting for payment for longer than the limit', async () => {
    const { service, findMany } = setup('production');
    findMany.mockResolvedValue([]);
    const now = new Date('2026-12-15T12:00:00Z');
    await service.expireUnpaid(now);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'PENDING_PAYMENT',
          placedAt: { lt: new Date('2026-12-15T11:30:00Z') },
        }) as object,
      }),
    );
  });

  it('survives a database error in a sweep', async () => {
    const { service, findMany } = setup('production');
    findMany.mockRejectedValue(new Error('database is down'));
    await expect(service.tick()).resolves.toBeUndefined();
  });

  it('does not start a sweep while one is running', async () => {
    const { service, findMany } = setup('production');
    let finish: (rows: unknown[]) => void = () => undefined;
    findMany.mockReturnValue(
      new Promise<unknown[]>((resolve) => {
        finish = resolve;
      }),
    );
    const first = service.tick();
    await service.tick();
    expect(findMany).toHaveBeenCalledTimes(1);
    finish([]);
    await first;
  });
});
