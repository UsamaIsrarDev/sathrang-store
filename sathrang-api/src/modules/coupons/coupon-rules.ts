import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { CouponType } from '../../generated/prisma/client';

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
