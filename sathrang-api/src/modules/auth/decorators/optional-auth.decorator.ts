import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest, AuthUser } from '../auth.types';

export const OPTIONAL_AUTH_KEY = 'optionalAuth';

/**
 * The route works with or without a login, like the cart: a guest has no
 * token, a customer has one.
 *
 * - No `Authorization` header: the request goes on as a guest.
 * - A token: it is checked like on any other route. An expired or invalid one
 *   is `401`, never "treated as a guest", so a client with an expired token
 *   refreshes it instead of silently seeing an empty guest cart.
 */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);

/** The logged-in user, or `undefined` for a guest. Use with `@OptionalAuth()`. */
export const OptionalUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<Partial<AuthenticatedRequest>>().user,
);
