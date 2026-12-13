import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { AppConfig } from '../../config/app.config';
import type { AuthConfig } from '../../config/auth.config';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { PasswordService } from './password.service';
import { SessionsService, type SessionMeta } from './sessions.service';
import type { IssuedRefreshToken } from './sessions.service';

const MINUTE_MS = 60 * 1000;

// One reset email per account per minute. It stops someone from using the
// forgot-password form to fill a stranger's inbox, and the link already sent
// keeps working in the meantime.
const RESEND_COOLDOWN_MS = MINUTE_MS;

// One text for a token that is unknown, expired or already used, so a client
// learns nothing about which it was. The code lets the page offer a new link.
const INVALID_RESET_TOKEN = {
  error: 'INVALID_RESET_TOKEN',
  message: 'Invalid or expired reset token',
};

// Like refresh tokens: 32 random bytes cannot be guessed, so a fast hash is
// enough, and the unique index on the hash makes the lookup cheap.
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Forgot, reset and change password. Whenever a password changes, every
 * session of that user is revoked in the same transaction: whoever knew the
 * old password (or stole a refresh token) is logged out.
 */
@Injectable()
export class PasswordManagementService {
  private readonly logger = new Logger(PasswordManagementService.name);
  private readonly resetTtlMs: number;
  private readonly clientUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionsService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.resetTtlMs =
      config.getOrThrow<AuthConfig>('auth').passwordResetTtlMinutes * MINUTE_MS;
    this.clientUrl = config.getOrThrow<AppConfig>('app').clientUrl;
  }

  /**
   * Emails a reset link when the account exists and is active. It returns the
   * same way (and the controller answers the same `204`) for every other case,
   * so the form cannot be used to find out which emails have an account.
   */
  async requestReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user || user.status !== 'ACTIVE') {
      return;
    }

    const recent = await this.prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent) {
      return;
    }

    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Only the newest link works. Older unused ones are marked as used.
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + this.resetTtlMs),
        },
      });
    });

    // Not awaited: a slow mail server must not make the request slower for an
    // existing account than for an unknown one. A failure is logged (without
    // the link) and the customer can ask again.
    this.mail
      .sendPasswordReset({
        to: user.email,
        firstName: user.firstName,
        resetUrl: this.resetUrl(token),
        expiresInMinutes: this.resetTtlMs / MINUTE_MS,
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Could not send the password reset email for user ${user.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }

  /** Sets a new password with a reset token, then ends every session. */
  async reset(token: string, newPassword: string): Promise<void> {
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(INVALID_RESET_TOKEN);
    }

    // Hashing is slow, so it happens before the transaction opens.
    const passwordHash = await this.passwords.hash(newPassword);

    const changed = await this.prisma.$transaction(async (tx) => {
      // The condition makes the token single-use: of two simultaneous requests
      // with the same token only one finds it unused and wins.
      const now = new Date();
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (count !== 1) {
        return false;
      }

      // Any other link that was sent is useless now.
      await tx.passwordResetToken.updateMany({
        where: { userId: row.userId, usedAt: null },
        data: { usedAt: now },
      });
      await this.users.updatePasswordHash(row.userId, passwordHash, tx);
      await this.sessions.revokeAllForUser(row.userId, tx);
      return true;
    });

    if (!changed) {
      throw new BadRequestException(INVALID_RESET_TOKEN);
    }
  }

  /**
   * Changes the password of a logged-in user. Every session is revoked, and a
   * new one is started for this device, so the user stays logged in here and
   * is logged out everywhere else.
   */
  async change(
    userId: string,
    currentPassword: string,
    newPassword: string,
    meta: SessionMeta,
  ): Promise<IssuedRefreshToken> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    // 422 on the field, not 401: a 401 would make the client think its access
    // token expired and try to refresh it.
    if (!(await this.passwords.verify(user.passwordHash, currentPassword))) {
      throw new FieldValidationException(
        'currentPassword',
        'Current password is incorrect',
      );
    }
    if (newPassword === currentPassword) {
      throw new FieldValidationException(
        'newPassword',
        'New password must be different from the current password',
      );
    }

    const passwordHash = await this.passwords.hash(newPassword);
    return this.prisma.$transaction(async (tx) => {
      await this.users.updatePasswordHash(userId, passwordHash, tx);
      await this.sessions.revokeAllForUser(userId, tx);
      return this.sessions.create(userId, meta, undefined, tx);
    });
  }

  private resetUrl(token: string): string {
    const url = new URL('/reset-password', this.clientUrl);
    url.searchParams.set('token', token);
    return url.toString();
  }
}
