'use client';

import { Button } from '@/components/ui/Button';
import { useCheckout } from '../hooks/useCheckout';
import { AddressStep } from './AddressStep';
import { CheckoutSteps } from './CheckoutSteps';
import { ShippingSummary } from './ShippingSummary';

export function CheckoutView() {
  const checkout = useCheckout();

  if (checkout.isLoading) {
    return (
      <p role="status" className="text-muted">
        Loading your order…
      </p>
    );
  }

  if (checkout.loadError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-danger">{checkout.loadError}</p>
        <Button type="button" onClick={checkout.retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (checkout.redirecting) {
    return (
      <p role="status" className="text-muted">
        Taking you back to your cart…
      </p>
    );
  }

  return (
    <>
      <CheckoutSteps current={checkout.step} />
      {checkout.step === 'address' && <AddressStep onContinue={checkout.completeAddress} />}
      {checkout.step === 'review' && checkout.draft && (
        <ShippingSummary draft={checkout.draft} onEdit={checkout.editAddress} />
      )}
    </>
  );
}
