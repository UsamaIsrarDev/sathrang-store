import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import {
  couponErrorMessage,
  couponLabel,
  isCartProblem,
  normalizeCoupon,
  quoteErrorMessage,
  shippingLabel,
} from './quote-state';

const withDetails = (status: number, code: string, message: string, detail: object) =>
  new ApiError(status, code, message, [detail as unknown as { field: string; message: string }]);

describe('normalizeCoupon', () => {
  it('trims and writes the code in capitals', () => {
    expect(normalizeCoupon('  welcome10 ')).toBe('WELCOME10');
  });
  it('treats a blank box as no code', () => {
    expect(normalizeCoupon('   ')).toBeUndefined();
  });
});

describe('couponLabel', () => {
  it('shows a percentage', () => {
    expect(couponLabel({ code: 'WELCOME10', type: 'PERCENT', value: 10 }, 'EUR')).toBe(
      'WELCOME10 (10% off)',
    );
  });
  it('shows a fixed amount as money', () => {
    expect(couponLabel({ code: 'SPRING5', type: 'FIXED', value: 500 }, 'EUR')).toBe(
      'SPRING5 (€5.00 off)',
    );
  });
});

describe('shippingLabel', () => {
  it('says Free instead of a zero price', () => {
    expect(shippingLabel(0, 'EUR')).toBe('Free');
  });
  it('formats a price', () => {
    expect(shippingLabel(500, 'EUR')).toBe('€5.00');
  });
});

describe('isCartProblem', () => {
  it('is true for stock trouble and an empty cart', () => {
    expect(isCartProblem(new ApiError(409, 'OUT_OF_STOCK', 'x'))).toBe(true);
    expect(isCartProblem(new ApiError(400, 'EMPTY_CART', 'x'))).toBe(true);
  });
  it('is false for a coupon problem, a network error and an unknown error', () => {
    expect(isCartProblem(new ApiError(422, 'INVALID_COUPON', 'x'))).toBe(false);
    expect(isCartProblem(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(false);
    expect(isCartProblem(new Error('x'))).toBe(false);
  });
});

describe('quoteErrorMessage', () => {
  it('says the cart is empty', () => {
    expect(quoteErrorMessage(new ApiError(400, 'EMPTY_CART', 'The cart is empty'))).toBe(
      'Your cart is empty.',
    );
  });
  it('tells how many are left and sends the customer to the cart', () => {
    const error = withDetails(409, 'OUT_OF_STOCK', 'Some items cannot be bought', {
      variantId: 'v1',
      available: 2,
    });
    expect(quoteErrorMessage(error)).toBe('Only 2 available. Go back to your cart to fix it.');
  });
  it('asks to wait after too many requests', () => {
    expect(quoteErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'))).toMatch(/wait/);
  });
  it('mentions the connection when the API cannot be reached', () => {
    expect(quoteErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'x'))).toMatch(/connection/);
  });
  it('does not show the text of an unknown error', () => {
    expect(quoteErrorMessage(new Error('secret detail'))).toBe(
      'We could not calculate your total. Please try again.',
    );
  });
});

describe('couponErrorMessage', () => {
  it('uses the API message for a code that is not valid, used up or expired', () => {
    expect(couponErrorMessage(new ApiError(422, 'INVALID_COUPON', 'This code is not valid'), 'EUR')).toBe(
      'This code is not valid',
    );
    expect(couponErrorMessage(new ApiError(422, 'COUPON_EXPIRED', 'This code has expired'), 'EUR')).toBe(
      'This code has expired',
    );
  });
  it('names the minimum when the cart is below it', () => {
    const error = withDetails(422, 'INVALID_COUPON', 'The cart is below the minimum for this code', {
      minSubtotalCents: 5000,
    });
    expect(couponErrorMessage(error, 'EUR')).toBe('Spend at least €50.00 to use this code.');
  });
  it('treats stock trouble as a cart problem, not a coupon problem', () => {
    const error = withDetails(409, 'OUT_OF_STOCK', 'x', { variantId: 'v1', available: 0 });
    expect(couponErrorMessage(error, 'EUR')).toMatch(/Go back to your cart/);
  });
  it('asks to wait after too many attempts', () => {
    expect(couponErrorMessage(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'), 'EUR')).toMatch(/wait/);
  });
  it('does not show the text of an unknown error', () => {
    expect(couponErrorMessage(new Error('secret detail'), 'EUR')).toBe(
      'We could not check the code. Please try again.',
    );
  });
});
