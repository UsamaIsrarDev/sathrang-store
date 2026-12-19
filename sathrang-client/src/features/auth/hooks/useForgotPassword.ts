'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { ApiError } from '@/lib/api/api-error';
import { forgotPassword } from '../api';
import { passwordResetErrorMessage } from '../password-reset';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../schemas';

/** Ask for a reset link. `sentTo` is set once the API accepted the request. */
export function useForgotPassword() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema) as unknown as Resolver<ForgotPasswordValues>,
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await forgotPassword(values);
      setSentTo(values.email);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const field = error.details.find((detail) => detail.field === 'email');
      if (field) form.setError('email', { message: field.message });
      else form.setError('root', { message: passwordResetErrorMessage(error) });
    }
  });

  /** Back to the form, with the email still in it. */
  const sendAnother = () => setSentTo(null);

  return { form, onSubmit, sentTo, sendAnother };
}
