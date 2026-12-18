'use client';

import { Button } from '@/components/ui/Button';
import { useAddresses } from '@/features/addresses/hooks/useAddresses';
import { addressLines } from '../checkout-state';
import type { AddressChoice, CheckoutDraft } from '../types';

/** What the customer chose in the address step, with a way back to change it. */
export function ShippingSummary({ draft, onEdit }: { draft: CheckoutDraft; onEdit: () => void }) {
  const { addresses } = useAddresses();
  const lookup = (choice: AddressChoice) =>
    choice.kind === 'inline' ? choice.address : addresses.find((saved) => saved.id === choice.addressId);
  const address = lookup(draft.shipping);
  const billing = draft.billing ? lookup(draft.billing) : undefined;

  return (
    <section aria-labelledby="ship-to-heading" className="rounded-lg bg-surface p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 id="ship-to-heading" className="text-xl">
          Ship to
        </h2>
        <Button type="button" onClick={onEdit} className="bg-transparent text-primary underline hover:bg-transparent">
          Change
        </Button>
      </div>
      {draft.email && <p className="mt-2 text-sm">{draft.email}</p>}
      <div className="mt-2">
        {address ? (
          addressLines(address).map((line, index) => (
            <p key={index} className={index === 0 ? 'font-medium' : 'text-sm'}>
              {line}
            </p>
          ))
        ) : (
          <p className="text-sm text-muted">Saved address</p>
        )}
      </div>
      <h3 className="mt-4 text-base font-medium">Billing address</h3>
      <div className="mt-1">
        {!draft.billing ? (
          <p className="text-sm text-muted">Same as the delivery address</p>
        ) : billing ? (
          addressLines(billing).map((line, index) => (
            <p key={index} className={index === 0 ? 'font-medium' : 'text-sm'}>
              {line}
            </p>
          ))
        ) : (
          <p className="text-sm text-muted">Saved address</p>
        )}
      </div>
      {draft.note && <p className="mt-3 text-sm text-muted">Note: {draft.note}</p>}
    </section>
  );
}
