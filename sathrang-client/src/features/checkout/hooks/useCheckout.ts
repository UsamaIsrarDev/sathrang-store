'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { canCheckout, cartErrorMessage } from '@/features/cart/cart-state';
import { useCart } from '@/features/cart/hooks/useCart';
import type { CheckoutDraft, CheckoutStep } from '../types';

/**
 * The page level of checkout: waits for the cart, sends the visitor back to the cart when
 * there is nothing to buy (empty, or a line that cannot be bought), and remembers the
 * step and what the customer decided so far.
 */
export function useCheckout() {
  const router = useRouter();
  const { cart, isLoading, error, refetch } = useCart();
  const [step, setStep] = useState<CheckoutStep>('address');
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);

  const blocked = cart !== undefined && !canCheckout(cart);
  useEffect(() => {
    if (blocked) router.replace('/cart');
  }, [blocked, router]);

  return {
    isLoading,
    loadError: error ? cartErrorMessage(error) : null,
    retry: () => void refetch(),
    redirecting: blocked,
    step,
    draft,
    completeAddress: (next: CheckoutDraft) => {
      setDraft(next);
      setStep('review');
    },
    editAddress: () => setStep('address'),
  };
}
