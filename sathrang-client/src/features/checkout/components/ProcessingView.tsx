'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useOrderProgress } from '@/features/orders/hooks/useOrderProgress';
import { parseOrderNumber, paymentOutcome, SUCCESS_PATH } from '@/features/orders/order-state';

/**
 * Where Stripe sends the browser back to. Coming back does not mean paid: this page
 * asks the API (which hears from Stripe by webhook) until the order is paid.
 */
export function ProcessingView() {
  const router = useRouter();
  const number = parseOrderNumber(useSearchParams().get('order'));
  const progress = useOrderProgress(number, true);
  const { order } = progress;
  const outcome = order ? paymentOutcome(order.status) : null;

  useEffect(() => {
    if (number !== null && outcome === 'paid') router.replace(SUCCESS_PATH(number));
  }, [number, outcome, router]);

  if (number === null) {
    return (
      <EmptyState
        title="We could not find that order"
        description="The link is missing an order number."
        action={{ href: '/', label: 'Continue shopping' }}
      />
    );
  }

  if (progress.isSettingUp) {
    return (
      <p role="status" className="text-muted">
        Checking your order…
      </p>
    );
  }

  if (progress.cannotRead) {
    return (
      <EmptyState
        title="Order received"
        description="We cannot show this order on this device. We will email you when the payment is confirmed."
        action={{ href: '/', label: 'Continue shopping' }}
      />
    );
  }

  if (outcome === 'paid') {
    return (
      <p role="status" className="text-muted">
        Payment received. Taking you to your order…
      </p>
    );
  }

  if (outcome === 'closed') {
    return (
      <EmptyState
        title="This order is closed"
        description="It was cancelled or refunded, so it is not being processed. If you were charged, the money goes back to your card."
        action={{ href: '/', label: 'Continue shopping' }}
      />
    );
  }

  if (progress.timedOut) {
    return (
      <div role="status" className="space-y-4">
        <p>We are confirming your payment. You will get an email, or check My orders.</p>
        <p className="text-sm text-muted">Order #{number}</p>
      </div>
    );
  }

  if (progress.error && !order) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-danger">We could not check your order. Please try again.</p>
        <Button type="button" onClick={progress.refetch}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div role="status" className="space-y-2">
      <p>Confirming your payment…</p>
      <p className="text-sm text-muted">Order #{number}. Please do not close this page.</p>
    </div>
  );
}
