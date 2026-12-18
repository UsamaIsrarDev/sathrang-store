'use client';

import { Elements } from '@stripe/react-stripe-js';
import { Button } from '@/components/ui/Button';
import { getStripe } from '@/lib/stripe';
import { formatPrice } from '@/lib/utils/format-price';
import { elementsCurrency } from '../payment-state';
import type { CheckoutDraft, PlacedOrder, Quote } from '../types';
import { usePlaceOrder } from '../hooks/usePlaceOrder';
import { PaymentForm } from './PaymentForm';

type Props = {
  draft: CheckoutDraft;
  quote: Quote | undefined;
  couponCode: string | undefined;
  placed: PlacedOrder | null;
  onPlaced: (placed: PlacedOrder) => void;
  onBack: () => void;
};

/** Step 3: pay with Stripe's Payment Element. Stripe is loaded here and nowhere else. */
export function PaymentStep({ draft, quote, couponCode, placed, onPlaced, onBack }: Props) {
  const place = usePlaceOrder(onPlaced);
  const stripe = getStripe();

  if (!stripe) {
    return (
      <div role="alert" className="space-y-4">
        <p className="text-danger">Card payments are not set up on this site yet.</p>
        <Button type="button" onClick={onBack}>
          Back to review
        </Button>
      </div>
    );
  }

  if (!quote) {
    return (
      <p role="status" className="text-muted">
        Calculating your total…
      </p>
    );
  }

  return (
    <section aria-labelledby="payment-heading" className="space-y-4">
      <h2 id="payment-heading" className="text-xl">
        Payment
      </h2>
      {/* The amount here is what Stripe shows and checks; the order is priced by the API. */}
      <Elements
        stripe={stripe}
        options={{
          mode: 'payment',
          amount: quote.totalCents,
          currency: elementsCurrency(quote.currency),
        }}
      >
        <PaymentForm
          placed={placed}
          placeOrder={() => place({ draft, couponCode })}
          totalLabel={formatPrice(quote.totalCents, quote.currency)}
          onBack={onBack}
        />
      </Elements>
    </section>
  );
}
