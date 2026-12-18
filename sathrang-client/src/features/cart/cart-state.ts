import { ApiError } from '@/lib/api/api-error';
import type { Cart, CartLine, MergeResult } from './types';

/** The API shows stock up to this number; more is shown as this number. */
export const STOCK_CAP = 10;
/** The most units one line can hold. */
export const MAX_LINE_QUANTITY = 99;

/** How many units a shopper may pick when `available` units can be bought. */
export function maxQuantity(available: number): number {
  return available >= STOCK_CAP ? MAX_LINE_QUANTITY : Math.max(available, 0);
}

export function clampQuantity(value: number, max: number): number {
  return Math.min(Math.max(Math.trunc(value) || 1, 1), Math.max(max, 1));
}

/** Why a line cannot be bought now, or null when it can. */
export function lineProblem(line: CartLine): string | null {
  if (line.available) return null;
  return line.availableQuantity === 0
    ? 'No longer available. Remove it to continue.'
    : `Only ${line.availableQuantity} available. Lower the quantity to continue.`;
}

/** Checkout needs a cart with lines in which every line can be bought. */
export function canCheckout(cart: Pick<Cart, 'items'>): boolean {
  return cart.items.length > 0 && cart.items.every((line) => line.available);
}

/** The accessible name of the cart link in the header. */
export function cartLinkLabel(itemCount: number): string {
  if (itemCount <= 0) return 'Cart';
  return `Cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;
}

/** The sentence to show for a failed cart request. */
export function cartErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 409 && error.error === 'OUT_OF_STOCK') {
    // For this error `details` holds `{ variantId, available }`, not field messages.
    const available = (error.details[0] as { available?: number } | undefined)?.available;
    if (available === 0) return 'Sorry, this item is out of stock.';
    if (typeof available === 'number') return `Only ${available} available.`;
  }
  return error.message;
}

/**
 * One sentence for every line of the guest cart that the merge could not add in full.
 * The name comes from the merged cart; a line that was added not at all may not be in it.
 */
export function mergeNoticeLines(result: Pick<MergeResult, 'items' | 'adjustments'>): string[] {
  return result.adjustments.map((adjustment) => {
    const line = result.items.find((item) => item.variantId === adjustment.variantId);
    const name = line ? `${line.productTitle} (${line.variantTitle})` : 'An item';
    return adjustment.added === 0
      ? `${name}: ${adjustment.requested} could not be added.`
      : `${name}: ${adjustment.added} of ${adjustment.requested} added.`;
  });
}
