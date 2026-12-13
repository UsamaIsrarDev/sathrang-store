import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import type { MailService } from '../mail/mail.service';
import type { UsersService } from '../users/users.service';
import { PasswordManagementService } from './password-management.service';
import type { PasswordService } from './password.service';
import type { SessionsService } from './sessions.service';

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const dbUser = {
  id: 'user-1',
  email: 'anna@example.com',
  passwordHash: 'stored-hash',
  firstName: 'Anna',
  status: 'ACTIVE',
};

describe('PasswordManagementService', () => {
  const passwordResetToken = {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  };
  const tx = { passwordResetToken };
  const prisma = { passwordResetToken, $transaction: jest.fn() };
  const users = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    updatePasswordHash: jest.fn(),
  };
  const passwords = { hash: jest.fn(), verify: jest.fn() };
  const sessions = { revokeAllForUser: jest.fn(), create: jest.fn() };
  const mail = { sendPasswordReset: jest.fn() };
  const meta = { userAgent: 'Jest', ip: '203.0.113.7' };
  const issued = { token: 'new-refresh', expiresAt: new Date('2027-01-12') };
  let service: PasswordManagementService;

  const storedToken = (change: Record<string, unknown> = {}) => ({
    id: 'reset-1',
    userId: 'user-1',
    usedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...change,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) =>
      Promise.resolve(cb(tx)),
    );
    passwordResetToken.findFirst.mockResolvedValue(null);
    passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
    mail.sendPasswordReset.mockResolvedValue(undefined);
    passwords.hash.mockResolvedValue('new-hash');
    sessions.create.mockResolvedValue(issued);
    const config = {
      getOrThrow: (key: string) =>
        key === 'auth'
          ? { passwordResetTtlMinutes: 30 }
          : { clientUrl: 'https://shop.example.com' },
    };
    service = new PasswordManagementService(
      prisma as unknown as PrismaService,
      users as unknown as UsersService,
      passwords as unknown as PasswordService,
      sessions as unknown as SessionsService,
      mail as unknown as MailService,
      config as unknown as ConfigService,
    );
  });

  describe('requestReset', () => {
    beforeEach(() => users.findByEmail.mockResolvedValue(dbUser));

    it('stores the hash and emails the link with the configured lifetime', async () => {
      await service.requestReset('anna@example.com');

      const stored = passwordResetToken.create.mock.calls[0][0].data;
      expect(stored.userId).toBe('user-1');
      const { resetUrl, ...rest } = mail.sendPasswordReset.mock.calls[0][0];
      expect(rest).toEqual({
        to: 'anna@example.com',
        firstName: 'Anna',
        expiresInMinutes: 30,
      });
      const url = new URL(resetUrl);
      expect(url.origin + url.pathname).toBe(
        'https://shop.example.com/reset-password',
      );
      const token = url.searchParams.get('token') as string;
      expect(stored.tokenHash).toBe(hashOf(token));
      expect(
        JSON.stringify(passwordResetToken.create.mock.calls),
      ).not.toContain(token);
      const lifetime = stored.expiresAt.getTime() - Date.now();
      expect(lifetime).toBeGreaterThan(29 * 60_000);
      expect(lifetime).toBeLessThanOrEqual(30 * 60_000);
    });

    it('retires the older links in the same transaction as the new one', async () => {
      await service.requestReset('anna@example.com');

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      const retired = passwordResetToken.updateMany.mock.invocationCallOrder[0];
      const created = passwordResetToken.create.mock.invocationCallOrder[0];
      expect(retired).toBeLessThan(created);
    });

    it('does nothing for an unknown email', async () => {
      users.findByEmail.mockResolvedValue(null);

      await expect(
        service.requestReset('x@example.com'),
      ).resolves.toBeUndefined();

      expect(passwordResetToken.create).not.toHaveBeenCalled();
      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('does nothing for a suspended user', async () => {
      users.findByEmail.mockResolvedValue({ ...dbUser, status: 'SUSPENDED' });

      await service.requestReset('anna@example.com');

      expect(passwordResetToken.create).not.toHaveBeenCalled();
      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('does nothing when a link was requested in the last minute', async () => {
      passwordResetToken.findFirst.mockResolvedValue({ id: 'recent' });

      await service.requestReset('anna@example.com');

      const { where } = passwordResetToken.findFirst.mock.calls[0][0];
      const since = where.createdAt.gt.getTime();
      expect(Date.now() - since).toBeGreaterThanOrEqual(59_000);
      expect(Date.now() - since).toBeLessThan(61_000);
      expect(passwordResetToken.create).not.toHaveBeenCalled();
      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('does not wait for the mail server', async () => {
      mail.sendPasswordReset.mockReturnValue(new Promise(() => undefined));

      await expect(
        service.requestReset('anna@example.com'),
      ).resolves.toBeUndefined();
    });
  });

  describe('reset', () => {
    beforeEach(() =>
      passwordResetToken.findUnique.mockResolvedValue(storedToken()),
    );

    it('looks the token up by hash, never by value', async () => {
      await service.reset('the-token', 'New!Passw0rd-x');

      expect(passwordResetToken.findUnique).toHaveBeenCalledWith({
        where: { tokenHash: hashOf('the-token') },
      });
    });

    it('changes the password, uses up every link and ends every session', async () => {
      await service.reset('the-token', 'New!Passw0rd-x');

      expect(passwords.hash).toHaveBeenCalledWith('New!Passw0rd-x');
      expect(users.updatePasswordHash).toHaveBeenCalledWith(
        'user-1',
        'new-hash',
        tx,
      );
      expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-1', tx);
      expect(passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('claims the token only while it is unused and unexpired', async () => {
      await service.reset('the-token', 'New!Passw0rd-x');

      expect(passwordResetToken.updateMany.mock.calls[0][0].where).toEqual({
        id: 'reset-1',
        usedAt: null,
        expiresAt: { gt: expect.any(Date) },
      });
    });

    it.each([
      ['unknown', null],
      ['used', storedToken({ usedAt: new Date() })],
      ['expired', storedToken({ expiresAt: new Date(Date.now() - 1) })],
    ])('rejects a %s token without touching anything', async (_name, row) => {
      passwordResetToken.findUnique.mockResolvedValue(row);

      await expect(service.reset('t', 'New!Passw0rd-x')).rejects.toThrow(
        BadRequestException,
      );

      expect(passwords.hash).not.toHaveBeenCalled();
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
      expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('rejects when another request used the token first, and changes nothing', async () => {
      passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.reset('t', 'New!Passw0rd-x')).rejects.toMatchObject({
        response: { error: 'INVALID_RESET_TOKEN' },
      });

      expect(users.updatePasswordHash).not.toHaveBeenCalled();
      expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('hashes the password before the transaction opens', async () => {
      await service.reset('t', 'New!Passw0rd-x');

      expect(passwords.hash.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.$transaction.mock.invocationCallOrder[0],
      );
    });
  });

  describe('change', () => {
    beforeEach(() => {
      users.findById.mockResolvedValue(dbUser);
      passwords.verify.mockResolvedValue(true);
    });

    it('checks the current password against the stored hash', async () => {
      await service.change('user-1', 'Old!Passw0rd-x', 'New!Passw0rd-x', meta);

      expect(passwords.verify).toHaveBeenCalledWith(
        'stored-hash',
        'Old!Passw0rd-x',
      );
    });

    it('stores the new hash, ends every session and starts one for this device', async () => {
      const result = await service.change(
        'user-1',
        'Old!Passw0rd-x',
        'New!Passw0rd-x',
        meta,
      );

      expect(users.updatePasswordHash).toHaveBeenCalledWith(
        'user-1',
        'new-hash',
        tx,
      );
      expect(sessions.revokeAllForUser).toHaveBeenCalledWith('user-1', tx);
      expect(sessions.create).toHaveBeenCalledWith(
        'user-1',
        meta,
        undefined,
        tx,
      );
      expect(
        sessions.revokeAllForUser.mock.invocationCallOrder[0],
      ).toBeLessThan(sessions.create.mock.invocationCallOrder[0]);
      expect(result).toBe(issued);
    });

    it('rejects a wrong current password on that field and changes nothing', async () => {
      passwords.verify.mockResolvedValue(false);

      const error = await service
        .change('user-1', 'wrong', 'New!Passw0rd-x', meta)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(FieldValidationException);
      expect((error as FieldValidationException).getResponse()).toMatchObject({
        details: [
          {
            field: 'currentPassword',
            message: 'Current password is incorrect',
          },
        ],
      });
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
      expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('rejects a new password equal to the current one', async () => {
      await expect(
        service.change('user-1', 'Same!Passw0rd-x', 'Same!Passw0rd-x', meta),
      ).rejects.toMatchObject({
        response: { details: [{ field: 'newPassword' }] },
      });
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('answers 401 when the user no longer exists', async () => {
      users.findById.mockResolvedValue(null);

      await expect(
        service.change('user-1', 'a', 'New!Passw0rd-x', meta),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
