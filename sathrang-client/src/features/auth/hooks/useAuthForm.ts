'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, type DefaultValues, type FieldValues, type Path, type Resolver } from 'react-hook-form';
import type { z } from 'zod';
import { ApiError } from '@/lib/api/api-error';
import { setAccessToken } from '@/lib/api/session';
import { mergeGuestCart } from '@/features/cart/api';
import { showMergeNotice } from '@/features/cart/cart-ui';
import { authKeys, type AuthUser } from '../api';
import { safeNext } from '../safe-next';

/** The shared part of login and register: validate, send, sign in, redirect. */
export function useAuthForm<T extends FieldValues>(
  schema: z.ZodType<T, T>,
  send: (values: T) => Promise<{ user: AuthUser; accessToken: string }>,
  defaultValues: DefaultValues<T>,
) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const queryClient = useQueryClient();
  const form = useForm<T>({
    resolver: zodResolver(schema) as unknown as Resolver<T>,
    defaultValues,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const { user, accessToken } = await send(values);
      await queryClient.cancelQueries({ queryKey: authKeys.me });
      setAccessToken(accessToken);
      // Before the cart is read as this user's. A failure keeps the token for the next try.
      // What the merge could not add in full is shown to the customer after the redirect.
      showMergeNotice(await mergeGuestCart().catch(() => null));
      queryClient.setQueryData(authKeys.signedOut, false);
      queryClient.setQueryData(authKeys.me, user);
      router.replace(next);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const fields = error.details.filter((detail) => detail.field in defaultValues);
      fields.forEach((d) => form.setError(d.field as Path<T>, { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: error.message });
    }
  });

  return { form, onSubmit, next };
}
