'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm, type Resolver } from 'react-hook-form';
import { ApiError } from '@/lib/api/api-error';
import { trackOrder } from '../api';
import { trackOrderSchema, type TrackOrderValues } from '../schemas';
import { parseTypedOrderNumber, trackErrorMessage } from '../track-order';

const FIELDS = ['number', 'email'] as const;

/**
 * Look an order up by its number and email. The answer is kept in this component only: it is
 * about one person's order, so it is not put in the shared query cache, and a new lookup
 * starts by clearing the old answer.
 */
export function useTrackOrder() {
  const lookup = useMutation({
    mutationFn: ({ number, email }: { number: number; email: string }) => trackOrder(number, email),
  });
  const form = useForm<TrackOrderValues>({
    resolver: zodResolver(trackOrderSchema) as unknown as Resolver<TrackOrderValues>,
    defaultValues: { number: '', email: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const number = parseTypedOrderNumber(values.number);
    if (number === null) return;
    try {
      await lookup.mutateAsync({ number, email: values.email });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const fields = error.details.filter((detail) => (FIELDS as readonly string[]).includes(detail.field));
      fields.forEach((d) => form.setError(d.field as (typeof FIELDS)[number], { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: trackErrorMessage(error) });
    }
  });

  return { form, onSubmit, order: lookup.data };
}
