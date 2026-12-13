import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AuthConfig } from '../../config/auth.config';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** What the API remembers about the device that logged in. */
export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export interface IssuedRefreshToken {
  /** The secret that goes into the cookie. Only its hash is stored. */
  token: string;
  expiresAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const REJECTED = 'Invalid or expired refresh token';

// The token is 32 random bytes, so a fast hash is enough (unlike a password,
// it cannot be guessed). The unique index on the hash makes lookups cheap.
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Refresh tokens. Each login starts a "family". Every refresh retires the
 * token that was used and issues a new one in the same family. A token that
 * comes back after it was retired was copied by someone, so the whole family
 * is revoked and the real user has to log in again.
 */
@Injectable()
export class SessionsService {
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.ttlMs = config.getOrThrow<AuthConfig>('auth').refreshTtlDays * DAY_MS;
  }

  /** Starts a new family (a login) unless a `familyId` is given (a refresh). */
  async create(
    userId: string,
    meta: SessionMeta,
    familyId: string = randomUUID(),
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<IssuedRefreshToken> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMs);

    await db.session.create({
      data: {
        userId,
        familyId,
        refreshTokenHash: hashToken(token),
        userAgent: meta.userAgent,
        ip: meta.ip,
        expiresAt,
      },
    });
    return { token, expiresAt };
  }

  /**
   * Trades a refresh token for a new one. Throws 401 for anything wrong, with
   * one message, so a client learns nothing about why.
   */
  async rotate(
    token: string,
    meta: SessionMeta,
  ): Promise<{ userId: string; refresh: IssuedRefreshToken }> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hashToken(token) },
      include: { user: { select: { status: true } } },
    });
    if (!session) {
      throw new UnauthorizedException(REJECTED);
    }

    // Already retired or logged out: someone is replaying an old token.
    if (session.revokedAt) {
      await this.revokeFamily(session.familyId);
      throw new UnauthorizedException(REJECTED);
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException(REJECTED);
    }
    if (session.user.status !== 'ACTIVE') {
      await this.revokeFamily(session.familyId);
      throw new UnauthorizedException(REJECTED);
    }

    // Retire the old token and issue the new one together. `revokedAt: null`
    // in the condition means that of two simultaneous requests with the same
    // token only one wins; the other finds nothing to update.
    const refresh = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count !== 1) {
        return null;
      }
      return this.create(session.userId, meta, session.familyId, tx);
    });

    if (!refresh) {
      await this.revokeFamily(session.familyId);
      throw new UnauthorizedException(REJECTED);
    }
    return { userId: session.userId, refresh };
  }

  /** Logout of one device. Only a token of this user can be revoked. */
  async revokeByToken(userId: string, token: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: {
        refreshTokenHash: hashToken(token),
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  /** Logout of every device. Pass `db` to run inside a transaction. */
  async revokeAllForUser(
    userId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    await db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
