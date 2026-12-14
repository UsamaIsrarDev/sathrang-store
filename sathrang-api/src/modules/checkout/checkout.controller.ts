import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  OptionalAuth,
  OptionalUser,
} from '../auth/decorators/optional-auth.decorator';
import type { AuthUser } from '../auth/auth.types';
import { viewerOf } from '../cart/cart.controller';
import { CartToken } from '../cart/cart-token.decorator';
import { CheckoutService, type Quote } from './checkout.service';
import { QuoteDto } from './dto/quote.dto';
import { ValidateCouponDto } from './dto/validate-coupon.dto';

// Stricter than the general limit, so coupon codes cannot be guessed quickly.
const COUPON_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const QUOTE_LIMIT = { default: { limit: 20, ttl: 60_000 } };

/** Open to guests: they buy without an account. */
@Controller()
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @OptionalAuth()
  @Throttle(QUOTE_LIMIT)
  @Post('checkout/quote')
  @HttpCode(HttpStatus.OK)
  quote(
    @Body() dto: QuoteDto,
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<Quote> {
    return this.checkout.quote(viewerOf(user, token), dto.couponCode);
  }

  @OptionalAuth()
  @Throttle(COUPON_LIMIT)
  @Post('coupons/validate')
  @HttpCode(HttpStatus.OK)
  validateCoupon(
    @Body() dto: ValidateCouponDto,
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): ReturnType<CheckoutService['validateCoupon']> {
    return this.checkout.validateCoupon(viewerOf(user, token), dto.code);
  }
}
