'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { useAddressStep } from '../hooks/useAddressStep';
import type { CheckoutDraft } from '../types';
import { AddressChoices } from './AddressChoices';
import { AddressFields } from './AddressFields';

const LOGIN_FROM_CHECKOUT = `/login?next=${encodeURIComponent('/checkout')}`;

export function AddressStep({ onContinue }: { onContinue: (draft: CheckoutDraft) => void }) {
  const step = useAddressStep(onContinue);

  if (step.isLoading) {
    return (
      <p role="status" className="text-muted">
        Loading your addresses…
      </p>
    );
  }

  if (step.loadError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-danger">{step.loadError}</p>
        <Button type="button" onClick={step.retry}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={step.onSubmit} noValidate className="space-y-6">
      {step.errors.root && (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-sm text-danger">
          {step.errors.root.message}
        </p>
      )}

      {step.isGuest ? (
        <section aria-labelledby="address-heading">
          <h2 id="address-heading" className="text-2xl">
            Delivery address
          </h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            Have an account?{' '}
            <Link href={LOGIN_FROM_CHECKOUT} className="text-primary underline">
              Log in
            </Link>{' '}
            to use your saved addresses.
          </p>
          <AddressFields field={step.register} errors={step.errors} email={step.register('email')} />
        </section>
      ) : (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-2xl font-heading font-semibold">Delivery address</legend>
          <AddressChoices
            name="address"
            addresses={step.addresses}
            selected={step.selected}
            onSelect={step.select}
          />
          {step.usingNewAddress && (
            <div className="pt-2">
              <AddressFields field={step.register} errors={step.errors} />
              <p className="mt-3 text-sm text-muted">This address is saved to your account.</p>
            </div>
          )}
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="mb-2 text-2xl font-heading font-semibold">Billing address</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={step.billingSame}
            onChange={(event) => step.setBillingSame(event.target.checked)}
            className="size-4"
          />
          <span>Same as the delivery address</span>
        </label>
        {!step.billingSame && !step.isGuest && (
          <div className="space-y-3">
            <AddressChoices
              name="billing-address"
              addresses={step.addresses}
              selected={step.billingSelected}
              onSelect={step.selectBilling}
            />
          </div>
        )}
        {!step.billingSame && step.usingNewBilling && (
          <div className="pt-2">
            <AddressFields
              field={step.registerBilling}
              errors={step.billingErrors}
              section="billing"
            />
            {!step.isGuest && (
              <p className="mt-3 text-sm text-muted">This billing address is used for this order only.</p>
            )}
          </div>
        )}
      </fieldset>

      <Textarea
        label="Order note (optional)"
        rows={3}
        maxLength={500}
        error={step.errors.note?.message}
        {...step.register('note')}
      />

      <Button type="submit" loading={step.submitting}>
        Continue to review
      </Button>
    </form>
  );
}
