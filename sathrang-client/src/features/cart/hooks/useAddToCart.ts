'use client';

import { useState } from 'react';
import { cartErrorMessage, clampQuantity, maxQuantity } from '../cart-state';
import { useCart } from './useCart';
import { useCartMutations } from './useCartMutations';

type Variant = { id: string; inStock: boolean; stock: number };

export function useAddToCart(variant: Variant) {
  const [quantity, setQuantityState] = useState(1);
  const { sessionReady } = useCart();
  const { add } = useCartMutations();
  const max = variant.inStock ? maxQuantity(variant.stock) : 0;

  return {
    quantity,
    max,
    // Adding before the session is known could put the item in a guest cart.
    canAdd: variant.inStock && sessionReady,
    isAdding: add.isPending,
    added: add.isSuccess,
    error: add.error ? cartErrorMessage(add.error) : null,
    setQuantity: (value: number) => {
      add.reset();
      setQuantityState(clampQuantity(value, max));
    },
    submit: () => add.mutate({ variantId: variant.id, quantity }),
  };
}
