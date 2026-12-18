import { getCartToken } from '@/features/cart/cart-token';
import { api } from '@/lib/api/client';
import type { PlaceOrderBody, PlacedOrder, Quote } from './types';

/** `['quote', ownerId, couponCode | null]`: a new code is a new price, so a new entry. */
export const quoteKeys = {
  all: ['quote'] as const,
  of: (owner: string, couponCode?: string) => ['quote', owner, couponCode ?? null] as const,
};

/**
 * Totals (discount, shipping, tax) of the caller's cart. Nothing is saved and the coupon
 * is not used up. A wrong code is `422` here too, so this also checks a code.
 */
export const fetchQuote = (couponCode?: string) =>
  api<Quote>('/checkout/quote', {
    method: 'POST',
    body: couponCode ? { couponCode } : {},
    cartToken: getCartToken(),
  });

/**
 * Turns the cart into an order and starts its payment. The cart is emptied by the API
 * in the same step, and the stock is held until the order is paid or expires.
 */
export const placeOrder = (body: PlaceOrderBody) =>
  api<PlacedOrder>('/checkout', {
    method: 'POST',
    body,
    cartToken: getCartToken(),
  });
