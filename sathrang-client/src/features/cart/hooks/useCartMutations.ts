'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addCartItem, cartKeys, removeCartItem, updateCartItem } from '../api';

/** Every change ends by marking the cart stale, so each screen reads the new one. */
export function useCartMutations() {
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: cartKeys.all });

  const add = useMutation({
    mutationFn: (v: { variantId: string; quantity: number }) =>
      addCartItem(v.variantId, v.quantity),
    onSuccess,
  });
  const setQuantity = useMutation({
    mutationFn: (v: { itemId: string; quantity: number }) => updateCartItem(v.itemId, v.quantity),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (itemId: string) => removeCartItem(itemId),
    onSuccess,
  });

  return { add, setQuantity, remove };
}
