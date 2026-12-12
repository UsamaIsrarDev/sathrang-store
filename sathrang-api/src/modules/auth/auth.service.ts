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

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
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
  ) {}

  /** Creates a customer. The role is never taken from the request. */
  async register(dto: RegisterDto): Promise<AuthResult> {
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

    return this.result(user);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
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

    return this.result(user);
  }

  private async result(user: User): Promise<AuthResult> {
    const payload: AccessTokenPayload = { sub: user.id };
    return {
      user: toPublicUser(user),
      accessToken: await this.jwt.signAsync(payload),
    };
  }
}
