import { cartErrorMessage } from '@/features/cart/cart-state';
import { ApiError } from '@/lib/api/api-error';
import { formatPrice } from '@/lib/utils/format-price';
import type { AppliedCoupon } from './types';

/** The API writes codes in capitals, so the box does too. A blank box means no code. */
export function normalizeCoupon(input: string): string | undefined {
  return input.trim().toUpperCase() || undefined;
}

/** For example `WELCOME10 (10% off)` or `SPRING5 (€5.00 off)`. */
export function couponLabel(coupon: AppliedCoupon, currency: string): string {
  const off =
    coupon.type === 'PERCENT'
      ? `${coupon.value}% off`
      : `${formatPrice(coupon.value, currency)} off`;
  return `${coupon.code} (${off})`;
}

export function shippingLabel(cents: number, currency: string): string {
  return cents === 0 ? 'Free' : formatPrice(cents, currency);
}

/** The cart changed after the customer left it, so the fix is in the cart, not here. */
export function isCartProblem(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (
    (error.statusCode === 409 && error.error === 'OUT_OF_STOCK') ||
    (error.statusCode === 400 && error.error === 'EMPTY_CART')
  );
}

/** The sentence to show when the totals cannot be calculated. */
export function quoteErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.error === 'EMPTY_CART') return 'Your cart is empty.';
  if (isCartProblem(error)) return `${cartErrorMessage(error)} Go back to your cart to fix it.`;
  if (error instanceof ApiError && error.statusCode === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (error instanceof ApiError && error.statusCode === 0) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  return 'We could not calculate your total. Please try again.';
}

/** The sentence to show under the coupon box. */
export function couponErrorMessage(error: unknown, currency: string): string {
  if (isCartProblem(error)) return quoteErrorMessage(error);
  if (error instanceof ApiError) {
    if (error.error === 'INVALID_COUPON') {
      // For this error `details` holds `{ minSubtotalCents }`, not a field message.
      const min = (error.details[0] as { minSubtotalCents?: number } | undefined)?.minSubtotalCents;
      if (typeof min === 'number') return `Spend at least ${formatPrice(min, currency)} to use this code.`;
      return error.message;
    }
    if (error.error === 'COUPON_EXPIRED') return error.message;
    if (error.statusCode === 429) return 'Too many attempts. Please wait a minute and try again.';
  }
  return 'We could not check the code. Please try again.';
}
