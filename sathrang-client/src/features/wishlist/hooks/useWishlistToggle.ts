'use client';

import { isSaved, wishlistErrorMessage } from '../wishlist-state';
import { useWishlist } from './useWishlist';
import { useWishlistMutations } from './useWishlistMutations';

/** The heart of one product: is it saved, and save or remove it. */
export function useWishlistToggle(productId: string) {
  const { entries, isLoading } = useWishlist();
  const { add, remove } = useWishlistMutations();
  const saved = isSaved(entries, productId);
  const failure = add.error ?? remove.error;

  return {
    saved,
    // Until the list is known, a click could save a product that is already saved.
    isBusy: isLoading || add.isPending || remove.isPending,
    error: failure ? wishlistErrorMessage(failure) : null,
    toggle: () => {
      add.reset();
      remove.reset();
      if (saved) remove.mutate(productId);
      else add.mutate(productId);
    },
  };
}
