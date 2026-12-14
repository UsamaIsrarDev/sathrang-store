import { randomBytes } from 'node:crypto';
import type { ProductStatus } from '../../generated/prisma/client';

/** The most units of one variant in one cart line. */
export const MAX_LINE_QUANTITY = 99;

/** The header a guest sends so the API finds the guest's cart. */
export const CART_TOKEN_HEADER = 'x-cart-token';

// "g_" and 32 random bytes in base64url (43 characters). Anything else cannot
// be a token this API made, so it is never looked up in the database.
const GUEST_TOKEN = /^g_[A-Za-z0-9_-]{43}$/;

/**
 * A new guest token: 256 random bits, so nobody can guess another guest's
 * cart. Only the API makes tokens; a token sent by a client is never adopted
 * as the identity of a new cart.
 */
export function newGuestToken(): string {
  return `g_${randomBytes(32).toString('base64url')}`;
}

/** The token from the header, or `undefined` when it is missing or malformed. */
export function parseGuestToken(raw: unknown): string | undefined {
  return typeof raw === 'string' && GUEST_TOKEN.test(raw) ? raw : undefined;
}

export interface Purchasable {
  isActive: boolean;
  productStatus: ProductStatus;
}

/** A variant can be bought when it is switched on and its product is published. */
export function isPurchasable({ isActive, productStatus }: Purchasable) {
  return isActive && productStatus === 'PUBLISHED';
}

/**
 * The most a cart line of this variant may hold right now: the stock, but no
 * more than a line allows, and nothing when the variant cannot be bought.
 */
export function lineLimit(purchasable: boolean, stock: number): number {
  return purchasable ? Math.min(stock, MAX_LINE_QUANTITY) : 0;
}

/**
 * The quantity a merge leaves in the customer's line. A merge never refuses
 * and never takes away what the customer already had: it adds the guest's
 * units up to the limit. A line that is already above the limit (the stock
 * dropped since) stays as it is.
 */
export function mergedQuantity(
  existing: number,
  incoming: number,
  limit: number,
): number {
  return Math.max(existing, Math.min(existing + incoming, limit));
}
