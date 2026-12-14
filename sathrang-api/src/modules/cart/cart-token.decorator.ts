import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CART_TOKEN_HEADER, parseGuestToken } from './cart-rules';

/** The guest token from `X-Cart-Token`, or `undefined` (missing or malformed). */
export const CartToken = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined =>
    parseGuestToken(
      ctx.switchToHttp().getRequest<Request>().headers[CART_TOKEN_HEADER],
    ),
);
