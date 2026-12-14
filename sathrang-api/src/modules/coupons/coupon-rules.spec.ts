import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { Coupon } from '../../generated/prisma/client';
import {
  assertCouponTerms,
  assertCouponUsable,
  type CouponTerms,
} from './coupon-rules';

const terms = (changes: Partial<CouponTerms> = {}): CouponTerms => ({
  type: 'PERCENT',
  value: 10,
  startsAt: null,
  expiresAt: null,
  ...changes,
});

const EARLIER = new Date('2027-01-01T00:00:00Z');
const LATER = new Date('2027-02-01T00:00:00Z');

describe('assertCouponTerms', () => {
  it('accepts a percentage up to 100', () => {
    expect(() => assertCouponTerms(terms({ value: 100 }))).not.toThrow();
  });

  it('rejects a percentage above 100', () => {
    expect(() => assertCouponTerms(terms({ value: 101 }))).toThrow(
      FieldValidationException,
    );
  });

  it('accepts a fixed amount above 100 cents', () => {
    expect(() =>
      assertCouponTerms(terms({ type: 'FIXED', value: 500 })),
    ).not.toThrow();
  });

  it('accepts a window that starts before it ends', () => {
    expect(() =>
      assertCouponTerms(terms({ startsAt: EARLIER, expiresAt: LATER })),
    ).not.toThrow();
  });

  it.each([
    ['reversed', LATER, EARLIER],
    ['empty', EARLIER, EARLIER],
  ])('rejects a %s window', (_, startsAt, expiresAt) => {
    expect(() => assertCouponTerms(terms({ startsAt, expiresAt }))).toThrow(
      FieldValidationException,
    );
  });
});

describe('assertCouponUsable', () => {
  const NOW = new Date('2027-01-15T00:00:00Z');
  const coupon = (changes: Partial<Coupon> = {}): Coupon => ({
    id: 'id',
    code: 'WELCOME10',
    type: 'PERCENT',
    value: 10,
    minSubtotalCents: 1000,
    maxUses: 5,
    usedCount: 0,
    startsAt: EARLIER,
    expiresAt: LATER,
    isActive: true,
    createdAt: EARLIER,
    updatedAt: EARLIER,
    ...changes,
  });

  it('returns a coupon that can be used', () => {
    expect(assertCouponUsable(coupon(), 1000, NOW).code).toBe('WELCOME10');
  });

  it.each([
    ['unknown', null, 'not valid'],
    ['switched off', coupon({ isActive: false }), 'not valid'],
    ['not started', coupon({ startsAt: LATER }), 'not valid'],
    ['expired', coupon({ expiresAt: NOW }), 'expired'],
    ['used up', coupon({ usedCount: 5 }), 'used up'],
    ['below the minimum', coupon({ minSubtotalCents: 1001 }), 'minimum'],
  ])('refuses a coupon that is %s', (_, value, message) => {
    expect(() => assertCouponUsable(value, 1000, NOW)).toThrow(message);
  });
});
