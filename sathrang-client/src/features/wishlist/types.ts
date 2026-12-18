import type { ProductListItem } from '@/features/catalog/types';

/** One saved product, as `GET /wishlist` lists it: the product list shape plus when it was saved. */
export type WishlistEntry = ProductListItem & { addedAt: string };

/** What the wishlist needs of `GET /products/:slug` to add a product to the cart. */
export type ProductVariants = { variants: { id: string; inStock: boolean }[] };
