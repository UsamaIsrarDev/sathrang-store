'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addToWishlist, removeFromWishlist, wishlistKeys } from '../api';

/**
 * After a change the list is read again, and the mutation stays busy until that is done,
 * so a button never shows the old state next to a finished click.
 */
export function useWishlistMutations() {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: wishlistKeys.all });

  const add = useMutation({ mutationFn: addToWishlist, onSettled });
  const remove = useMutation({ mutationFn: removeFromWishlist, onSettled });

  return { add, remove };
}
