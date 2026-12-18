'use client';

import { cartErrorMessage } from '../cart-state';
import { useCart } from './useCart';
import { useCartMutations } from './useCartMutations';

export function useCartPage() {
  const { cart, isLoading, error, refetch } = useCart();
  const { setQuantity, remove } = useCartMutations();
  const actionError = setQuantity.error ?? remove.error;

  return {
    cart,
    isLoading,
    loadError: error ? cartErrorMessage(error) : null,
    retry: () => void refetch(),
    busy: setQuantity.isPending || remove.isPending,
    actionError: actionError ? cartErrorMessage(actionError) : null,
    changeQuantity: (itemId: string, quantity: number) => {
      remove.reset();
      setQuantity.mutate({ itemId, quantity });
    },
    removeLine: (itemId: string) => {
      setQuantity.reset();
      remove.mutate(itemId);
    },
  };
}
