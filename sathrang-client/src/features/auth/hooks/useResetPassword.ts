'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { ApiError } from '@/lib/api/api-error';
import { setAccessToken } from '@/lib/api/session';
import { authKeys, resetPassword } from '../api';
import { isInvalidResetToken, passwordResetErrorMessage } from '../password-reset';
import { resetPasswordSchema, type ResetPasswordValues } from '../schemas';

export type ResetStatus = 'form' | 'done' | 'invalid-link';

/** The API ended every session of the user, this device's too. Drop what it held. */
function forgetSession(queryClient: QueryClient) {
  setAccessToken(null);
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
  queryClient.setQueryData(authKeys.me, null);
}

/**
 * Set a new password with the token from the email link. The token is read once and kept in
 * memory, and then taken out of the address bar and the history, so it is not left there or
 * sent on in a `Referer` header. A missing token is the same as a bad one.
 */
export function useResetPassword() {
  const fromAddress = useSearchParams().get('token');
  const [token] = useState(() => fromAddress?.trim() || null);
  const [status, setStatus] = useState<ResetStatus>(token ? 'form' : 'invalid-link');
  const queryClient = useQueryClient();
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema) as unknown as Resolver<ResetPasswordValues>,
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (fromAddress) window.history.replaceState(null, '', window.location.pathname);
  }, [fromAddress]);

  const onSubmit = form.handleSubmit(async ({ newPassword }) => {
    if (!token) return;
    try {
      await resetPassword({ token, newPassword });
      forgetSession(queryClient);
      form.reset();
      setStatus('done');
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (isInvalidResetToken(error)) return setStatus('invalid-link');
      const field = error.details.find((detail) => detail.field === 'newPassword');
      if (field) form.setError('newPassword', { message: field.message });
      else form.setError('root', { message: passwordResetErrorMessage(error) });
    }
  });

  return { form, onSubmit, status };
}
