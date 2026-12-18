'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import type { AddressValues } from '@/features/addresses/schemas';
import { useAddresses, useCreateAddress } from '@/features/addresses/hooks/useAddresses';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import {
  billingFor,
  cleanNote,
  NEW_ADDRESS,
  resolveSelection,
  toOrderAddress,
} from '../checkout-state';
import { emptyStepValues, stepSchemaFor, type AddressStepValues } from '../schemas';
import type { AddressChoice, CheckoutDraft } from '../types';

/**
 * Logic of the address step. A guest types an email and an address; a customer picks a
 * saved address or types a new one, which is saved to the account first so the order
 * can refer to it by id. The order is billed to the delivery address unless the customer
 * unticks that: then the billing address is a saved one (a customer) or one that is
 * typed. A typed billing address belongs to this order only and is not saved.
 */
export function useAddressStep(onContinue: (draft: CheckoutDraft) => void) {
  const { user } = useAuth();
  const isGuest = !user;
  const { addresses, isLoading, error, refetch } = useAddresses();
  const createAddress = useCreateAddress();
  const [chosen, setChosen] = useState<string | null>(null);
  const [billingSame, setBillingSame] = useState(true);
  const [billingChosen, setBillingChosen] = useState<string | null>(null);

  const selected = isGuest ? NEW_ADDRESS : resolveSelection(chosen, addresses);
  const usingNewAddress = selected === NEW_ADDRESS;
  const billingSelected = isGuest ? NEW_ADDRESS : resolveSelection(billingChosen, addresses, 'billing');
  const usingNewBilling = billingSelected === NEW_ADDRESS;
  const schema = stepSchemaFor({
    isGuest,
    newShipping: usingNewAddress,
    typedBilling: !billingSame && usingNewBilling,
  });

  const form = useForm<AddressStepValues>({
    // React Hook Form reads the resolver again on every submit, so the schema can change.
    resolver: (values, context, options) =>
      (zodResolver(schema) as unknown as Resolver<AddressStepValues>)(values, context, options),
    defaultValues: emptyStepValues,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const note = cleanNote(values.note);
    try {
      let shipping: AddressChoice;
      if (isGuest) {
        shipping = { kind: 'inline', address: toOrderAddress(values) };
      } else if (usingNewAddress) {
        const saved = await createAddress.mutateAsync(toOrderAddress(values));
        shipping = { kind: 'saved', addressId: saved.id };
      } else {
        shipping = { kind: 'saved', addressId: selected };
      }

      let billing: AddressChoice | undefined;
      if (!billingSame) {
        billing = usingNewBilling
          ? { kind: 'inline', address: toOrderAddress(values.billing) }
          : { kind: 'saved', addressId: billingSelected };
      }

      onContinue({
        shipping,
        billing: billingFor(shipping, billing),
        ...(isGuest ? { email: values.email } : {}),
        note,
      });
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
    billingSame,
    setBillingSame,
    billingSelected,
    selectBilling: setBillingChosen,
    usingNewBilling,
    register: form.register,
    registerBilling: (name: keyof AddressValues) => form.register(`billing.${name}`),
    errors: form.formState.errors,
    billingErrors: form.formState.errors.billing ?? {},
    submitting: form.formState.isSubmitting,
    onSubmit,
  };
}
