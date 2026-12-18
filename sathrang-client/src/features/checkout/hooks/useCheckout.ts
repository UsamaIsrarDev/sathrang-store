'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { canCheckout, cartErrorMessage } from '@/features/cart/cart-state';
import { useCart } from '@/features/cart/hooks/useCart';
import type { CheckoutDraft, CheckoutStep, PlacedOrder } from '../types';
import { useQuote } from './useQuote';

/**
 * The page level of checkout: waits for the cart, sends the visitor back to the cart when
 * there is nothing to buy (empty, or a line that cannot be bought), and remembers the
 * step, what the customer decided so far, the coupon code and the totals for it. After
 * the order is placed it also keeps that order, so a failed payment can be tried again.
 */
export function useCheckout() {
  const router = useRouter();
  const { cart, isLoading, error, refetch } = useCart();
  const [step, setStep] = useState<CheckoutStep>('address');
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [couponCode, setCouponCode] = useState<string | undefined>();
  // Once the order exists the API has emptied the cart. That is not a reason to leave.
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  const blocked = placed === null && cart !== undefined && !canCheckout(cart);
  useEffect(() => {
    if (blocked) router.replace('/cart');
  }, [blocked, router]);

  const ready = placed === null && cart !== undefined && !blocked;
  const quote = useQuote(couponCode, ready);

  return {
    isLoading,
    loadError: error ? cartErrorMessage(error) : null,
    retry: () => void refetch(),
    redirecting: blocked,
    currency: cart?.currency ?? placed?.order.currency,
    step,
    draft,
    quote: quote.quote,
    quoteLoading: quote.isLoading,
    quoteUpdating: quote.isUpdating,
    quoteError: quote.error,
    retryQuote: () => void quote.refetch(),
    couponCode,
    placed,
    onOrderPlaced: setPlaced,
    applyCoupon: setCouponCode,
    removeCoupon: () => setCouponCode(undefined),
    completeAddress: (next: CheckoutDraft) => {
      setDraft(next);
      setStep('review');
    },
    editAddress: () => setStep('address'),
    continueToPayment: () => setStep('payment'),
    backToReview: () => setStep('review'),
  };
}
