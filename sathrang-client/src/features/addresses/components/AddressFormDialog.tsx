'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { ComponentProps } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { CountrySelect } from '@/components/ui/CountrySelect';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/lib/api/api-error';
import {
  addressErrorMessage,
  emptyAccountValues,
  toCreateBody,
  toUpdateBody,
  valuesFromAddress,
} from '../address-form';
import { useCreateAddress } from '../hooks/useAddresses';
import { useUpdateAddress } from '../hooks/useAddressMutations';
import { accountAddressSchema, type AccountAddressValues } from '../schemas';
import type { Address } from '../types';

type Props = {
  open: boolean;
  /** The address being changed, or null for a new one. */
  address: Address | null;
  /** The customer has no address yet: the first one becomes both defaults by itself. */
  isFirst: boolean;
  onClose: () => void;
};

/** The form to add or change an address, in a dialog. It starts fresh every time it opens. */
export function AddressFormDialog({ open, address, isFirst, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={address ? 'Edit address' : 'Add an address'} size="lg">
      {/* Mounted only while open, so the form starts from the right values each time. */}
      <AddressForm address={address} isFirst={isFirst} onClose={onClose} />
    </Modal>
  );
}

function AddressForm({ address, isFirst, onClose }: Omit<Props, 'open'>) {
  const create = useCreateAddress();
  const update = useUpdateAddress();
  const form = useForm<AccountAddressValues>({
    resolver: zodResolver(accountAddressSchema) as unknown as Resolver<AccountAddressValues>,
    defaultValues: address ? valuesFromAddress(address) : emptyAccountValues,
  });
  const { register, formState } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (address) await update.mutateAsync({ id: address.id, body: toUpdateBody(values, address) });
      else await create.mutateAsync(toCreateBody(values));
      onClose();
    } catch (failure) {
      if (!(failure instanceof ApiError)) throw failure;
      const fields = failure.details.filter((detail) => detail.field in emptyAccountValues);
      fields.forEach((d) => form.setError(d.field as Path<AccountAddressValues>, { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: addressErrorMessage(failure) });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input label="Label (optional, for example Home)" error={errors.label?.message} {...register('label')} />
        </div>
        <div className="sm:col-span-2">
          <Input label="Full name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        </div>
        <div className="sm:col-span-2">
          <Input label="Address" autoComplete="address-line1" error={errors.line1?.message} {...register('line1')} />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Apartment, suite (optional)"
            autoComplete="address-line2"
            error={errors.line2?.message}
            {...register('line2')}
          />
        </div>
        <Input label="City" autoComplete="address-level2" error={errors.city?.message} {...register('city')} />
        <Input
          label="Region or state (optional)"
          autoComplete="address-level1"
          error={errors.region?.message}
          {...register('region')}
        />
        <Input
          label="Postal code"
          autoComplete="postal-code"
          error={errors.postalCode?.message}
          {...register('postalCode')}
        />
        <CountrySelect
          label="Country"
          placeholder="Select a country"
          autoComplete="country"
          error={errors.country?.message}
          {...register('country')}
        />
        <div className="sm:col-span-2">
          <Input label="Phone (optional)" type="tel" autoComplete="tel" error={errors.phone?.message} {...register('phone')} />
        </div>
      </div>

      {isFirst && !address ? (
        <p className="text-sm text-muted">This will be your default shipping and billing address.</p>
      ) : (
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Use as</legend>
          <DefaultBox
            label="My default shipping address"
            current={address?.isDefaultShipping}
            {...register('isDefaultShipping')}
          />
          <DefaultBox
            label="My default billing address"
            current={address?.isDefaultBilling}
            {...register('isDefaultBilling')}
          />
        </fieldset>
      )}

      {errors.root && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="border border-border-strong bg-transparent text-text hover:bg-surface"
        >
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {address ? 'Save changes' : 'Save address'}
        </Button>
      </div>
    </form>
  );
}

/**
 * A checkbox for a default. An address that already is the default shows it ticked and
 * cannot be unticked: the default moves only when another address is made the default.
 */
function DefaultBox({ label, current, ...props }: { label: string; current?: boolean } & ComponentProps<'input'>) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" {...props} disabled={current} defaultChecked={current ? true : undefined} className="size-4" />
      <span>
        {label}
        {current && <span className="text-muted"> (already). Make another address the default to change it.</span>}
      </span>
    </label>
  );
}
