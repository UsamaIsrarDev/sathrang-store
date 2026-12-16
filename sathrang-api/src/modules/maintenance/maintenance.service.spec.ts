import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../prisma/prisma.service';
import { BATCH_SIZE, MAX_BATCHES } from './maintenance-rules';
import {
  FIRST_RUN_AFTER_MS,
  MaintenanceService,
  RUN_EVERY_MS,
} from './maintenance.service';

const now = new Date('2026-12-17T12:00:00Z');

function rows(count: number, from = 0) {
  return Array.from({ length: count }, (_, i) => ({ id: `id-${from + i}` }));
}

function createService(nodeEnv = 'test') {
  const session = { findMany: jest.fn(), deleteMany: jest.fn() };
  const resetToken = { findMany: jest.fn(), deleteMany: jest.fn() };
  const cart = { findMany: jest.fn(), deleteMany: jest.fn() };
  for (const table of [session, resetToken, cart]) {
    table.findMany.mockResolvedValue([]);
    table.deleteMany.mockResolvedValue({ count: 0 });
  }

  const prisma = {
    session,
    passwordResetToken: resetToken,
    cart,
  } as unknown as PrismaService;
  const config = {
    getOrThrow: () => ({ nodeEnv }),
  } as unknown as ConfigService;
  return {
    service: new MaintenanceService(prisma, config),
    session,
    resetToken,
    cart,
  };
}

describe('MaintenanceService', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('purgeSessions', () => {
    it('deletes sessions that expired more than 7 days ago, not revoked ones', async () => {
      const { service, session } = createService();
      session.findMany.mockResolvedValueOnce(rows(3));
      session.deleteMany.mockResolvedValueOnce({ count: 3 });

      await expect(service.purgeSessions(now)).resolves.toBe(3);

      // Only `expiresAt` decides. A retired token must stay until it expires,
      // because replaying it is how a stolen login is detected.
      const where = { expiresAt: { lt: new Date('2026-12-10T12:00:00Z') } };
      expect(session.findMany).toHaveBeenCalledWith({
        where,
        select: { id: true },
        take: BATCH_SIZE,
      });
      expect(session.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['id-0', 'id-1', 'id-2'] }, ...where },
      });
    });

    it('does nothing when there is nothing to delete', async () => {
      const { service, session } = createService();

      await expect(service.purgeSessions(now)).resolves.toBe(0);
      expect(session.deleteMany).not.toHaveBeenCalled();
    });

    it('continues with the next batch while batches are full', async () => {
      const { service, session } = createService();
      session.findMany
        .mockResolvedValueOnce(rows(BATCH_SIZE))
        .mockResolvedValueOnce(rows(5, BATCH_SIZE));
      session.deleteMany
        .mockResolvedValueOnce({ count: BATCH_SIZE })
        .mockResolvedValueOnce({ count: 5 });

      await expect(service.purgeSessions(now)).resolves.toBe(BATCH_SIZE + 5);
      expect(session.findMany).toHaveBeenCalledTimes(2);
    });

    it('stops after the batch limit, the next run continues', async () => {
      const { service, session } = createService();
      session.findMany.mockResolvedValue(rows(BATCH_SIZE));
      session.deleteMany.mockResolvedValue({ count: BATCH_SIZE });

      await expect(service.purgeSessions(now)).resolves.toBe(
        MAX_BATCHES * BATCH_SIZE,
      );
      expect(session.findMany).toHaveBeenCalledTimes(MAX_BATCHES);
    });

    it('counts only what it deleted when another process was faster', async () => {
      const { service, session } = createService();
      session.findMany.mockResolvedValueOnce(rows(4));
      session.deleteMany.mockResolvedValueOnce({ count: 1 });

      await expect(service.purgeSessions(now)).resolves.toBe(1);
    });
  });

  describe('purgeResetTokens', () => {
    it('deletes reset tokens that expired more than a day ago', async () => {
      const { service, resetToken } = createService();
      resetToken.findMany.mockResolvedValueOnce(rows(2));
      resetToken.deleteMany.mockResolvedValueOnce({ count: 2 });

      await expect(service.purgeResetTokens(now)).resolves.toBe(2);

      const where = { expiresAt: { lt: new Date('2026-12-16T12:00:00Z') } };
      expect(resetToken.findMany).toHaveBeenCalledWith({
        where,
        select: { id: true },
        take: BATCH_SIZE,
      });
      expect(resetToken.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['id-0', 'id-1'] }, ...where },
      });
    });
  });

  describe('purgeGuestCarts', () => {
    it('deletes guest carts untouched for 30 days, lines included', async () => {
      const { service, cart } = createService();
      cart.findMany.mockResolvedValueOnce(rows(2));
      cart.deleteMany.mockResolvedValueOnce({ count: 2 });

      await expect(service.purgeGuestCarts(now)).resolves.toBe(2);

      // The age comes from the cart and from its lines: a cart in use only
      // changes its lines. A customer's cart (`userId`) is never touched.
      const since = new Date('2026-11-17T12:00:00Z');
      const where = {
        userId: null,
        updatedAt: { lt: since },
        items: { none: { updatedAt: { gte: since } } },
      };
      expect(cart.findMany).toHaveBeenCalledWith({
        where,
        select: { id: true },
        take: BATCH_SIZE,
      });
      expect(cart.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['id-0', 'id-1'] }, ...where },
      });
    });

    it('does nothing when no cart was abandoned', async () => {
      const { service, cart } = createService();

      await expect(service.purgeGuestCarts(now)).resolves.toBe(0);
      expect(cart.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('tick', () => {
    it('cleans every kind of row and logs what it deleted', async () => {
      const { service, session, resetToken, cart } = createService();
      session.findMany.mockResolvedValueOnce(rows(2));
      session.deleteMany.mockResolvedValueOnce({ count: 2 });
      resetToken.findMany.mockResolvedValueOnce(rows(1));
      resetToken.deleteMany.mockResolvedValueOnce({ count: 1 });
      cart.findMany.mockResolvedValueOnce(rows(4));
      cart.deleteMany.mockResolvedValueOnce({ count: 4 });
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

      await service.tick(now);

      expect(log).toHaveBeenCalledWith('Deleted 2 expired sessions');
      expect(log).toHaveBeenCalledWith(
        'Deleted 1 expired password reset tokens',
      );
      expect(log).toHaveBeenCalledWith('Deleted 4 abandoned guest carts');
    });

    it('is quiet when there was nothing to delete', async () => {
      const { service } = createService();
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

      await service.tick(now);

      expect(log).not.toHaveBeenCalled();
    });

    it('never throws, and a failure does not stop the other cleaning', async () => {
      const { service, session, resetToken } = createService();
      session.findMany.mockRejectedValue(new Error('database is down'));
      resetToken.findMany.mockResolvedValueOnce(rows(1));
      resetToken.deleteMany.mockResolvedValueOnce({ count: 1 });
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      jest.spyOn(Logger.prototype, 'log').mockImplementation();

      await expect(service.tick(now)).resolves.toBeUndefined();

      expect(error).toHaveBeenCalledWith(
        'Cleaning expired sessions failed: database is down',
      );
      expect(resetToken.deleteMany).toHaveBeenCalledTimes(1);
    });

    it('does not overlap itself, and can run again after it finished', async () => {
      const { service, session } = createService();
      let release: () => void = () => undefined;
      session.findMany.mockReturnValueOnce(
        new Promise<never[]>((resolve) => {
          release = () => resolve([]);
        }),
      );

      const first = service.tick(now);
      await service.tick(now);
      expect(session.findMany).toHaveBeenCalledTimes(1);

      release();
      await first;
      await service.tick(now);
      expect(session.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe('schedule', () => {
    it('sets no timer in the test environment', () => {
      jest.useFakeTimers();
      const { service, session } = createService('test');

      service.onApplicationBootstrap();
      jest.advanceTimersByTime(RUN_EVERY_MS * 2);

      expect(session.findMany).not.toHaveBeenCalled();
    });

    it('runs soon after the start, then every 6 hours, until shutdown', async () => {
      jest.useFakeTimers();
      const { service, session } = createService('production');

      service.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(FIRST_RUN_AFTER_MS - 1);
      expect(session.findMany).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(1);
      expect(session.findMany).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(RUN_EVERY_MS);
      expect(session.findMany).toHaveBeenCalledTimes(2);

      service.onModuleDestroy();
      await jest.advanceTimersByTimeAsync(RUN_EVERY_MS * 2);
      expect(session.findMany).toHaveBeenCalledTimes(2);
    });
  });
});
