import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../../generated/prisma/client';
import { UsersService } from '../users/users.service';
import type { AccessTokenPayload, PublicUser } from './auth.types';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { PasswordService } from './password.service';
import {
  SessionsService,
  type IssuedRefreshToken,
  type SessionMeta,
} from './sessions.service';

/** What the client receives in the response body. */
export interface AuthResult {
  user: PublicUser;
  accessToken: string;
}

/** The body plus the refresh token, which the controller puts in a cookie. */
export interface AuthSession extends AuthResult {
  refresh: IssuedRefreshToken;
}

export interface RefreshedSession {
  accessToken: string;
  refresh: IssuedRefreshToken;
}

// Same text for an unknown email and a wrong password, on purpose.
const INVALID_CREDENTIALS = 'Invalid email or password';

// Prisma's code for "unique constraint failed".
const UNIQUE_VIOLATION = 'P2002';

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionsService,
  ) {}

  /** Creates a customer. The role is never taken from the request. */
  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthSession> {
    const passwordHash = await this.passwords.hash(dto.password);

    let user: User;
    try {
      user = await this.users.create({
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        country: dto.country,
      });
    } catch (error) {
      // The unique index decides, so two simultaneous sign-ups with the same
      // email cannot both succeed.
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw error;
    }

    return this.start(user, meta);
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthSession> {
    const user = await this.users.findByEmail(dto.email);

    const passwordMatches = user
      ? await this.passwords.verify(user.passwordHash, dto.password)
      : await this.passwords.verifyDummy(dto.password);
    if (!user || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    // Only said after the password was right, so it does not reveal which
    // emails have an account.
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is suspended');
    }

    return this.start(user, meta);
  }

  /** Trades a refresh token for a new access token and a new refresh token. */
  async refresh(token: string, meta: SessionMeta): Promise<RefreshedSession> {
    const { userId, refresh } = await this.sessions.rotate(token, meta);
    return { accessToken: await this.signAccessToken(userId), refresh };
  }

  /** Ends the session of the cookie's token, when it belongs to this user. */
  async logout(
    userId: string,
    refreshToken: string | undefined,
  ): Promise<void> {
    if (refreshToken) {
      await this.sessions.revokeByToken(userId, refreshToken);
    }
  }

  logoutAll(userId: string): Promise<void> {
    return this.sessions.revokeAllForUser(userId);
  }

  private async start(user: User, meta: SessionMeta): Promise<AuthSession> {
    return {
      user: toPublicUser(user),
      accessToken: await this.signAccessToken(user.id),
      refresh: await this.sessions.create(user.id, meta),
    };
  }

  private signAccessToken(userId: string): Promise<string> {
    const payload: AccessTokenPayload = { sub: userId };
    return this.jwt.signAsync(payload);
  }
}
