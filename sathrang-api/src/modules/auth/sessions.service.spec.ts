import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { PrismaService } from '../../prisma/prisma.service';
import { SessionsService } from './sessions.service';

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');

describe('SessionsService', () => {
  const session = {
    create: jest.fn(),
    findUnique: jest.fn(),
    updateMany: jest.fn(),
  };
  const prisma = {
    session,
    $transaction: jest.fn(),
  };
  let service: SessionsService;

  const stored = (change: Record<string, unknown> = {}) => ({
    id: 'session-1',
    userId: 'user-1',
    familyId: 'family-1',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    user: { status: 'ACTIVE' },
    ...change,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) =>
      Promise.resolve(cb({ session })),
    );
    session.create.mockResolvedValue({});
    session.updateMany.mockResolvedValue({ count: 1 });
    const config = {
      getOrThrow: () => ({ refreshTtlDays: 30 }),
    } as unknown as ConfigService;
    service = new SessionsService(prisma as unknown as PrismaService, config);
  });

  describe('create', () => {
    it('returns a random token and stores only its hash', async () => {
      const issued = await service.create('user-1', {
        userAgent: 'UA',
        ip: '1.2.3.4',
      });

      expect(issued.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const [{ data }] = session.create.mock.calls[0] as [
        { data: Record<string, unknown> },
      ];
      expect(data['refreshTokenHash']).toBe(hashOf(issued.token));
      expect(JSON.stringify(data)).not.toContain(issued.token);
      expect(data).toMatchObject({
        userId: 'user-1',
        userAgent: 'UA',
        ip: '1.2.3.4',
      });
    });

    it('expires after the configured number of days', async () => {
      const before = Date.now();
      const { expiresAt } = await service.create('user-1', {});

      const days = (expiresAt.getTime() - before) / (24 * 60 * 60 * 1000);
      expect(days).toBeGreaterThan(29.99);
      expect(days).toBeLessThan(30.01);
    });

    it('starts a new family, or keeps the one it is given', async () => {
      await service.create('user-1', {});
      await service.create('user-1', {}, 'family-9');

      const families = session.create.mock.calls.map(
        ([arg]) => (arg as { data: { familyId: string } }).data.familyId,
      );
      expect(families[0]).toMatch(/^[0-9a-f-]{36}$/);
      expect(families[1]).toBe('family-9');
    });

    it('never issues the same token twice', async () => {
      const [a, b] = await Promise.all([
        service.create('user-1', {}),
        service.create('user-1', {}),
      ]);
      expect(a.token).not.toBe(b.token);
    });
  });

  describe('rotate', () => {
    it('retires the old session and issues one in the same family', async () => {
      session.findUnique.mockResolvedValue(stored());

      const { userId, refresh } = await service.rotate('old-token', {});

      expect(session.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { refreshTokenHash: hashOf('old-token') },
        }),
      );
      expect(session.updateMany).toHaveBeenCalledWith({
        where: { id: 'session-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(session.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          familyId: 'family-1',
        }),
      });
      expect(userId).toBe('user-1');
      expect(refresh.token).not.toBe('old-token');
    });

    it('rejects an unknown token', async () => {
      session.findUnique.mockResolvedValue(null);

      await expect(service.rotate('x', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(session.updateMany).not.toHaveBeenCalled();
    });

    it('revokes the family when a retired token comes back', async () => {
      session.findUnique.mockResolvedValue(stored({ revokedAt: new Date() }));

      await expect(service.rotate('old-token', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(session.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'family-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(session.create).not.toHaveBeenCalled();
    });

    it('rejects an expired token without touching the family', async () => {
      session.findUnique.mockResolvedValue(
        stored({ expiresAt: new Date(Date.now() - 1) }),
      );

      await expect(service.rotate('t', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(session.updateMany).not.toHaveBeenCalled();
    });

    it('revokes the family of a suspended user', async () => {
      session.findUnique.mockResolvedValue(
        stored({ user: { status: 'SUSPENDED' } }),
      );

      await expect(service.rotate('t', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { familyId: 'family-1', revokedAt: null },
        }),
      );
    });

    it('treats a lost race as a replay: revokes the family, issues nothing', async () => {
      session.findUnique.mockResolvedValue(stored());
      session.updateMany
        .mockResolvedValueOnce({ count: 0 }) // another request retired it first
        .mockResolvedValueOnce({ count: 2 }); // the family revoke

      await expect(service.rotate('t', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(session.create).not.toHaveBeenCalled();
      expect(session.updateMany).toHaveBeenLastCalledWith({
        where: { familyId: 'family-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('uses one message for every rejection', async () => {
      session.findUnique.mockResolvedValueOnce(null);
      session.findUnique.mockResolvedValueOnce(
        stored({ revokedAt: new Date() }),
      );

      const messages = await Promise.all(
        [1, 2].map((n) =>
          service.rotate(`t${n}`, {}).then(
            () => '',
            (e: Error) => e.message,
          ),
        ),
      );
      expect(new Set(messages).size).toBe(1);
    });
  });

  describe('revoking', () => {
    it('revokes one token of one user only', async () => {
      await service.revokeByToken('user-1', 'the-token');

      expect(session.updateMany).toHaveBeenCalledWith({
        where: {
          refreshTokenHash: hashOf('the-token'),
          userId: 'user-1',
          revokedAt: null,
        },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('revokes every open session of a user', async () => {
      await service.revokeAllForUser('user-1');

      expect(session.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('can run inside a transaction', async () => {
      const txSession = {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      };

      await service.revokeAllForUser('user-1', { session: txSession } as never);

      expect(txSession.updateMany).toHaveBeenCalledTimes(1);
      expect(session.updateMany).not.toHaveBeenCalled();
    });
  });
});
