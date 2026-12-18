'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { addressLines, NEW_ADDRESS } from '../checkout-state';
import { useAddressStep } from '../hooks/useAddressStep';
import type { CheckoutDraft } from '../types';
import { AddressFields } from './AddressFields';
import { ChoiceCard } from './ChoiceCard';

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
          <AddressFields register={step.register} errors={step.errors} withEmail />
        </section>
      ) : (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-2xl font-heading font-semibold">Delivery address</legend>
          {step.addresses.map((address) => (
            <ChoiceCard
              key={address.id}
              name="address"
              value={address.id}
              checked={step.selected === address.id}
              onSelect={step.select}
            >
              {addressLines(address).map((line, index) => (
                <span key={index} className={index === 0 ? 'block font-medium' : 'block text-sm'}>
                  {line}
                </span>
              ))}
            </ChoiceCard>
          ))}
          <ChoiceCard name="address" value={NEW_ADDRESS} checked={step.usingNewAddress} onSelect={step.select}>
            <span className="font-medium">Use a new address</span>
          </ChoiceCard>
          {step.usingNewAddress && (
            <div className="pt-2">
              <AddressFields register={step.register} errors={step.errors} withEmail={false} />
              <p className="mt-3 text-sm text-muted">This address is saved to your account.</p>
            </div>
          )}
        </fieldset>
      )}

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
