'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { cartErrorMessage } from '@/features/cart/cart-state';
import { addressName } from '@/features/addresses/address-form';
import { useAddresses } from '@/features/addresses/hooks/useAddresses';
import { addressLines } from '@/features/checkout/checkout-state';
import { overviewAddresses } from '../account-state';

const ADDRESSES_PATH = '/account/addresses';

/** The address used for shipping and the one used for billing, when the customer has chosen them. */
export function DefaultAddresses() {
  const { addresses, isLoading, error, refetch } = useAddresses();
  const defaults = overviewAddresses(addresses);
  const failed = Boolean(error) && addresses.length === 0;

  return (
    <section aria-labelledby="default-addresses-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="default-addresses-heading" className="text-2xl">
          Default address
        </h2>
        {addresses.length > 0 && (
          <Link href={ADDRESSES_PATH} className="text-sm text-primary underline">
            Manage addresses
          </Link>
        )}
      </div>

      {isLoading && (
        <p role="status" className="text-muted">
          Loading your addresses…
        </p>
      )}

      {failed && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">{cartErrorMessage(error)}</p>
          <Button type="button" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {!isLoading && !failed && addresses.length === 0 && (
        <p className="text-muted">
          You have no saved address.{' '}
          <Link href={ADDRESSES_PATH} className="text-primary underline">
            Add one
          </Link>
        </p>
      )}

      {defaults.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {defaults.map(({ address, shipping, billing }) => (
            <li key={address.id} className="space-y-2 rounded-lg bg-surface p-5">
              <p className="text-sm font-medium text-muted">
                {[shipping && 'Shipping', billing && 'Billing'].filter(Boolean).join(' and ')}
              </p>
              <h3 className="text-xl">{addressName(address)}</h3>
              <div>
                {addressLines(address).map((line, index) => (
                  <p key={index} className={index === 0 ? 'font-medium' : 'text-sm'}>
                    {line}
                  </p>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {addresses.length > 0 && defaults.length === 0 && (
        <p className="text-muted">
          None of your addresses is a default yet.{' '}
          <Link href={ADDRESSES_PATH} className="text-primary underline">
            Choose one
          </Link>
        </p>
      )}
    </section>
  );
}
