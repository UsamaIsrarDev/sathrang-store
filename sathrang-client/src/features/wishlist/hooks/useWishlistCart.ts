'use client';

import { useState } from 'react';
import { cartErrorMessage } from '@/features/cart/cart-state';
import { useCartMutations } from '@/features/cart/hooks/useCartMutations';
import { fetchProductVariants } from '../api';
import { cartPlan, wishlistErrorMessage } from '../wishlist-state';
import { ApiError } from '@/lib/api/api-error';

type State = 'idle' | 'working' | 'added' | 'choose' | 'unavailable' | 'failed';

/** Add one saved product to the cart, when its variants make the choice clear. */
export function useWishlistCart(slug: string) {
  const { add } = useCartMutations();
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setState('working');
    setError(null);
    try {
      const plan = cartPlan((await fetchProductVariants(slug)).variants);
      if (plan.kind !== 'add') {
        setState(plan.kind === 'choose' ? 'choose' : 'unavailable');
        return;
      }
      await add.mutateAsync({ variantId: plan.variantId, quantity: 1 });
      setState('added');
    } catch (failure) {
      if (!(failure instanceof ApiError)) throw failure;
      // A cart error (out of stock) has its own sentence; the product read has another.
      setError(failure.error === 'OUT_OF_STOCK' ? cartErrorMessage(failure) : wishlistErrorMessage(failure));
      setState('failed');
    }
  }

  return { state, error, isWorking: state === 'working', submit };
}
