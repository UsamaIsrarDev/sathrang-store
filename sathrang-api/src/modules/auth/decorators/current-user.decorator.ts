import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest, AuthUser } from '../auth.types';

/**
 * The logged-in user, or one field of it: `@CurrentUser()` or
 * `@CurrentUser('id')`. Only use it on routes that are not `@Public()`.
 */
export const CurrentUser = createParamDecorator(
  (field: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const { user } = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return field ? user[field] : user;
  },
);
