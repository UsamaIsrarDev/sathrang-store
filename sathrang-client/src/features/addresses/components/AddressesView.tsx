'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ADDRESS_LIMIT, addressErrorMessage, canAddAddress } from '../address-form';
import { useAddresses } from '../hooks/useAddresses';
import { useDeleteAddress, useUpdateAddress } from '../hooks/useAddressMutations';
import type { Address } from '../types';
import { AddressCard } from './AddressCard';
import { AddressFormDialog } from './AddressFormDialog';
import { DeleteAddressDialog } from './DeleteAddressDialog';

/** The customer's saved addresses: add, change, delete, and choose the defaults. */
export function AddressesView() {
  const { addresses, isLoading, error, refetch } = useAddresses();
  const update = useUpdateAddress();
  const remove = useDeleteAddress();
  // `null` closed, `'new'` an empty form, an address the form for that address.
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Address | null>(null);

  const canAdd = canAddAddress(addresses.length);
  const closeDelete = () => {
    setDeleting(null);
    remove.reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Your addresses</h1>
        {!isLoading && !error && (
          <Button
            type="button"
            onClick={() => {
              update.reset();
              setEditing('new');
            }}
            disabled={!canAdd}
          >
            Add an address
          </Button>
        )}
      </div>
      {!canAdd && (
        <p className="text-sm text-muted">You can save up to {ADDRESS_LIMIT} addresses. Delete one to add another.</p>
      )}

      {isLoading && (
        <p role="status" className="text-muted">
          Loading your addresses…
        </p>
      )}

      {Boolean(error) && addresses.length === 0 && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">Your saved addresses could not be loaded.</p>
          <Button type="button" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {update.isError && (
        <p role="alert" className="text-sm text-danger">
          {addressErrorMessage(update.error)}
        </p>
      )}

      {!isLoading && !error && addresses.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <h2 className="text-2xl">No saved addresses</h2>
          <p className="max-w-prose text-muted">Save an address here and pick it in one click at checkout.</p>
        </div>
      )}

      {addresses.length > 0 && (
        <ul className="grid gap-4 lg:grid-cols-2">
          {addresses.map((address) => (
            <AddressCard
              key={address.id}
              address={address}
              total={addresses.length}
              busy={update.isPending && update.variables?.id === address.id}
              onEdit={() => {
                update.reset();
                setEditing(address);
              }}
              onDelete={() => setDeleting(address)}
              onMakeDefault={(kind) =>
                update.mutate({
                  id: address.id,
                  body: kind === 'shipping' ? { isDefaultShipping: true } : { isDefaultBilling: true },
                })
              }
            />
          ))}
        </ul>
      )}

      <AddressFormDialog
        open={editing !== null}
        address={editing === 'new' ? null : editing}
        isFirst={addresses.length === 0}
        onClose={() => setEditing(null)}
      />

      <DeleteAddressDialog
        address={deleting}
        isDeleting={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSuccess: closeDelete });
        }}
        onClose={closeDelete}
      />
    </div>
  );
}
