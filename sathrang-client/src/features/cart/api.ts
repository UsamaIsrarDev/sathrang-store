import { api } from '@/lib/api/client';
import { clearCartToken, getCartToken, saveCartToken } from './cart-token';
import type { Cart, MergeResult } from './types';

/** `['cart', ownerId]`, so a guest and each customer have their own cache entry. */
export const cartKeys = {
  all: ['cart'] as const,
  of: (owner: string) => ['cart', owner] as const,
};

/** A guest cart answers with its token. Keep it, so the next request finds the cart. */
function remember(cart: Cart): Cart {
  if (cart.guestToken) saveCartToken(cart.guestToken);
  return cart;
}

const send = (path: string, method: string, body?: unknown) =>
  api<Cart>(path, { method, body, cartToken: getCartToken() });

export const fetchCart = () => send('/cart', 'GET');

export const addCartItem = (variantId: string, quantity: number) =>
  send('/cart/items', 'POST', { variantId, quantity }).then(remember);

export const updateCartItem = (itemId: string, quantity: number) =>
  send(`/cart/items/${encodeURIComponent(itemId)}`, 'PATCH', { quantity });

export const removeCartItem = (itemId: string) =>
  send(`/cart/items/${encodeURIComponent(itemId)}`, 'DELETE');

/**
 * After login: moves the guest cart into the customer's cart, then forgets the token.
 * Repeating it is safe, so a failure keeps the token for the next try.
 */
export async function mergeGuestCart(): Promise<MergeResult | null> {
  const token = getCartToken();
  if (!token) return null;
  const result = await api<MergeResult>('/cart/merge', { method: 'POST', cartToken: token });
  clearCartToken();
  return result;
}
