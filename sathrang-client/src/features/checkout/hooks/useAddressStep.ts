'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { useAddresses, useCreateAddress } from '@/features/addresses/hooks/useAddresses';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import { cleanNote, NEW_ADDRESS, resolveSelection, toOrderAddress } from '../checkout-state';
import {
  emptyStepValues,
  guestStepSchema,
  newAddressStepSchema,
  savedAddressStepSchema,
  type AddressStepValues,
} from '../schemas';
import type { CheckoutDraft } from '../types';

/**
 * Logic of the address step. A guest types an email and an address; a customer picks a
 * saved address or types a new one, which is saved to the account first so the order
 * can refer to it by id.
 */
export function useAddressStep(onContinue: (draft: CheckoutDraft) => void) {
  const { user } = useAuth();
  const isGuest = !user;
  const { addresses, isLoading, error, refetch } = useAddresses();
  const createAddress = useCreateAddress();
  const [chosen, setChosen] = useState<string | null>(null);

  const selected = isGuest ? NEW_ADDRESS : resolveSelection(chosen, addresses);
  const usingNewAddress = selected === NEW_ADDRESS;
  const schema = isGuest
    ? guestStepSchema
    : usingNewAddress
      ? newAddressStepSchema
      : savedAddressStepSchema;

  const form = useForm<AddressStepValues>({
    // React Hook Form reads the resolver again on every submit, so the schema can change.
    resolver: (values, context, options) =>
      (zodResolver(schema) as unknown as Resolver<AddressStepValues>)(values, context, options),
    defaultValues: emptyStepValues,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const note = cleanNote(values.note);
    try {
      if (isGuest) {
        onContinue({
          shipping: { kind: 'inline', address: toOrderAddress(values) },
          email: values.email,
          note,
        });
      } else if (usingNewAddress) {
        const saved = await createAddress.mutateAsync(toOrderAddress(values));
        onContinue({ shipping: { kind: 'saved', addressId: saved.id }, note });
      } else {
        onContinue({ shipping: { kind: 'saved', addressId: selected }, note });
      }
    } catch (failure) {
      if (!(failure instanceof ApiError)) throw failure;
      const fields = failure.details.filter((detail) => detail.field in emptyStepValues);
      fields.forEach((d) => form.setError(d.field as Path<AddressStepValues>, { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: failure.message });
    }
  });

  return {
    isGuest,
    addresses,
    isLoading,
    loadError: error ? 'Your saved addresses could not be loaded.' : null,
    retry: () => void refetch(),
    selected,
    select: setChosen,
    usingNewAddress,
    register: form.register,
    errors: form.formState.errors,
    submitting: form.formState.isSubmitting,
    onSubmit,
  };
}
