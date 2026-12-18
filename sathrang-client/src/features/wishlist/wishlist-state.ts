import { ApiError } from '@/lib/api/api-error';

/** The API keeps at most this many saved products. */
export const WISHLIST_LIMIT = 200;

export function isSaved(entries: readonly { id: string }[], productId: string): boolean {
  return entries.some((entry) => entry.id === productId);
}

/** What "Add to cart" does for a saved product. */
export type CartPlan = { kind: 'add'; variantId: string } | { kind: 'choose' } | { kind: 'unavailable' };

/**
 * The list does not say which variant to buy. A product with one variant is added at once.
 * With several, the customer picks on the product page, because choosing for them could
 * put the wrong size in the cart. Nothing in stock cannot be added.
 */
export function cartPlan(variants: readonly { id: string; inStock: boolean }[]): CartPlan {
  const buyable = variants.filter((variant) => variant.inStock);
  if (buyable.length === 0) return { kind: 'unavailable' };
  if (variants.length === 1) return { kind: 'add', variantId: buyable[0].id };
  return { kind: 'choose' };
}

/** The sentence to show when saving, removing or reading the wishlist fails. */
export function wishlistErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 409 && error.error === 'WISHLIST_LIMIT_REACHED') {
    return `You can save up to ${WISHLIST_LIMIT} products. Remove one to save another.`;
  }
  if (error.statusCode === 404) return 'This product is no longer available.';
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  return error.message;
}
