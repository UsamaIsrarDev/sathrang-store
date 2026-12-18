'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cartKeys } from '@/features/cart/api';
import { placeOrder } from '../api';
import { toPlaceOrderBody } from '../payment-state';
import type { CheckoutDraft, PlacedOrder } from '../types';

/**
 * Places the order. `onPlaced` runs first, so the page knows the order exists before the
 * cart (now empty) is read again: without that, the page would send the customer back
 * to the cart in the middle of paying.
 */
export function usePlaceOrder(onPlaced: (placed: PlacedOrder) => void) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (v: { draft: CheckoutDraft; couponCode?: string }) =>
      placeOrder(toPlaceOrderBody(v.draft, v.couponCode)),
    onSuccess: (placed) => {
      onPlaced(placed);
      void queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });

  return mutation.mutateAsync;
}
