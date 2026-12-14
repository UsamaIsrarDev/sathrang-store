import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { UsersService } from '../../users/users.service';
import type { AccessTokenPayload, AuthenticatedRequest } from '../auth.types';
import { OPTIONAL_AUTH_KEY } from '../decorators/optional-auth.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

export const JWT_ALGORITHM = 'HS256';

function readBearerToken(req: Request): string | undefined {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
}

/**
 * Global guard: every route needs a valid access token unless it is `@Public()`.
 *
 * A route with `@OptionalAuth()` also lets a request without any token through
 * (as a guest). A token that is sent must still be valid.
 *
 * Besides the signature it looks the user up, so a suspended user or a changed
 * role takes effect on the next request, not after the token expires. The
 * result is `req.user`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readBearerToken(req);
    const isOptional = this.reflector.getAllAndOverride<boolean | undefined>(
      OPTIONAL_AUTH_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!token && isOptional) {
      return true;
    }
    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }

    let payload: AccessTokenPayload;
    try {
      // Only HS256 is accepted, so a token cannot choose a weaker algorithm.
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        algorithms: [JWT_ALGORITHM],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user =
      typeof payload.sub === 'string'
        ? await this.users.findById(payload.sub)
        : null;
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    req.user = { id: user.id, email: user.email, role: user.role };
    return true;
  }
}
