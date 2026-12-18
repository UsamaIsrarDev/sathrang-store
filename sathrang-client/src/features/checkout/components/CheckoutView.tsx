'use client';

import { Button } from '@/components/ui/Button';
import { useCheckout } from '../hooks/useCheckout';
import { AddressStep } from './AddressStep';
import { CheckoutSteps } from './CheckoutSteps';
import { OrderSummary } from './OrderSummary';
import { PaymentStep } from './PaymentStep';
import { ReviewStep } from './ReviewStep';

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

  if (checkout.redirecting || !checkout.currency) {
    return (
      <p role="status" className="text-muted">
        Taking you back to your cart…
      </p>
    );
  }

  return (
    <>
      <CheckoutSteps current={checkout.step} />
      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div>
          {checkout.step === 'address' && <AddressStep onContinue={checkout.completeAddress} />}
          {checkout.step === 'review' && checkout.draft && (
            <ReviewStep
              draft={checkout.draft}
              quote={checkout.quote}
              currency={checkout.currency}
              updating={checkout.quoteUpdating}
              couponCode={checkout.couponCode}
              onEditAddress={checkout.editAddress}
              onApplyCoupon={checkout.applyCoupon}
              onRemoveCoupon={checkout.removeCoupon}
              onContinue={checkout.continueToPayment}
            />
          )}
          {checkout.step === 'payment' && checkout.draft && (
            <PaymentStep
              draft={checkout.draft}
              quote={checkout.quote}
              couponCode={checkout.couponCode}
              placed={checkout.placed}
              onPlaced={checkout.onOrderPlaced}
              onBack={checkout.backToReview}
            />
          )}
        </div>
        <OrderSummary
          quote={checkout.quote}
          isLoading={checkout.quoteLoading}
          isUpdating={checkout.quoteUpdating}
          error={checkout.quoteError}
          onRetry={checkout.retryQuote}
        />
      </div>
    </>
  );
}
