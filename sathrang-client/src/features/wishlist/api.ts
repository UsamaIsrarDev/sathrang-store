import { api } from '@/lib/api/client';
import type { ProductVariants, WishlistEntry } from './types';

/** `['wishlist', ownerId]`: logging out removes the cache, and each customer has their own. */
export const wishlistKeys = {
  all: ['wishlist'] as const,
  of: (owner: string) => ['wishlist', owner] as const,
};

/** The saved products, newest first. A saved product that is hidden now is not listed. */
export const fetchWishlist = () => api<WishlistEntry[]>('/wishlist');

/** Saving a product that is already saved is also `204`. An unknown product is `404`. */
export const addToWishlist = (productId: string) =>
  api<void>(`/wishlist/${encodeURIComponent(productId)}`, { method: 'PUT' });

/** Removing a product that was not saved is also `204`. */
export const removeFromWishlist = (productId: string) =>
  api<void>(`/wishlist/${encodeURIComponent(productId)}`, { method: 'DELETE' });

/** The variants of a product, because the wishlist list does not hold them. */
export const fetchProductVariants = (slug: string) =>
  api<ProductVariants>(`/products/${encodeURIComponent(slug)}`);
