import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { assertCouponTerms, type CouponTerms } from './coupon-rules';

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
