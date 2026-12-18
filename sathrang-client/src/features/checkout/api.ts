import { getCartToken } from '@/features/cart/cart-token';
import { api } from '@/lib/api/client';
import type { Quote } from './types';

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
