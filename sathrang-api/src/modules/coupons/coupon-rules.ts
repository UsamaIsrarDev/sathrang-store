import { UnprocessableEntityException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { Coupon, CouponType } from '../../generated/prisma/client';

export interface CouponTerms {
  type: CouponType;
  value: number;
  startsAt: Date | null;
  expiresAt: Date | null;
}

/**
 * Rules that need two fields together, so a DTO cannot check them. An update
 * passes the stored coupon with the changes already applied.
 */
export function assertCouponTerms(terms: CouponTerms): void {
  if (terms.type === 'PERCENT' && terms.value > 100) {
    throw new FieldValidationException(
      'value',
      'A percentage cannot be more than 100',
    );
  }
  if (terms.startsAt && terms.expiresAt && terms.startsAt >= terms.expiresAt) {
    throw new FieldValidationException(
      'expiresAt',
      'expiresAt must be later than startsAt',
    );
  }
}

/** The same answer for an unknown, switched off or future code. */
const invalidCoupon = (message = 'This code is not valid', details?: object) =>
  new UnprocessableEntityException({
    error: 'INVALID_COUPON',
    message,
    ...(details && { details: [details] }),
  });

/**
 * Returns the coupon when it can be used on this subtotal now, and throws
 * otherwise. Codes that were never live answer alike, so nobody can find out
 * which offers are being prepared.
 */
export function assertCouponUsable(
  coupon: Coupon | null,
  subtotalCents: number,
  now = new Date(),
): Coupon {
  if (!coupon?.isActive || (coupon.startsAt && coupon.startsAt > now)) {
    throw invalidCoupon();
  }
  if (coupon.expiresAt && coupon.expiresAt <= now) {
    throw new UnprocessableEntityException({
      error: 'COUPON_EXPIRED',
      message: 'This code has expired',
    });
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    throw invalidCoupon('This code has been used up');
  }
  if (subtotalCents < coupon.minSubtotalCents) {
    throw invalidCoupon('The cart is below the minimum for this code', {
      minSubtotalCents: coupon.minSubtotalCents,
    });
  }
  return coupon;
}
