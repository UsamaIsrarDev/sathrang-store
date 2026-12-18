'use client';

import { PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { isCartProblem } from '../quote-state';
import { checkoutReturnUrl, placeOrderErrorMessage, stripeErrorMessage } from '../payment-state';
import type { PlacedOrder } from '../types';

type Props = {
  /** The order, once it exists. A second try pays the same order, it does not place another. */
  placed: PlacedOrder | null;
  placeOrder: () => Promise<PlacedOrder>;
  /** The total to show on the button, from the quote. */
  totalLabel: string;
  onBack: () => void;
};

/**
 * Card details are typed into Stripe's own fields, never into ours. The order is placed
 * only when the customer presses Pay, so no stock is held while they are still looking.
 */
export function PaymentForm({ placed, placeOrder, totalLabel, onBack }: Props) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; cart: boolean } | null>(null);
  // State changes after a render, so a quick second click could still get through.
  const locked = useRef(false);

  async function pay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements || locked.current) return;
    locked.current = true;
    setBusy(true);
    setProblem(null);

    try {
      const checked = await elements.submit();
      if (checked.error) {
        setProblem({ message: stripeErrorMessage(checked.error), cart: false });
        return;
      }

      let order: PlacedOrder;
      try {
        order = placed ?? (await placeOrder());
      } catch (error) {
        setProblem({ message: placeOrderErrorMessage(error), cart: isCartProblem(error) });
        return;
      }

      // On success Stripe leaves this page for the return address, so this only returns
      // for an error (a declined card, for example) and the customer can try again.
      const result = await stripe.confirmPayment({
        elements,
        clientSecret: order.payment.clientSecret,
        confirmParams: {
          return_url: checkoutReturnUrl(window.location.origin, order.order.number),
        },
      });
      if (result.error) setProblem({ message: stripeErrorMessage(result.error), cart: false });
      else return; // being sent away: the button stays disabled
    } catch {
      setProblem({ message: stripeErrorMessage({}), cart: false });
    }
    locked.current = false;
    setBusy(false);
  }

  return (
    <form onSubmit={pay} className="space-y-6">
      <PaymentElement />

      {problem && (
        <div role="alert" className="space-y-2 text-sm">
          <p className="text-danger">{problem.message}</p>
          {problem.cart && (
            <Link href="/cart" className="inline-block text-primary underline">
              Back to your cart
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={busy} disabled={!stripe || !elements}>
          Pay {totalLabel}
        </Button>
        {!placed && (
          <Button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="bg-transparent text-primary underline hover:bg-transparent"
          >
            Back to review
          </Button>
        )}
      </div>
    </form>
  );
}
