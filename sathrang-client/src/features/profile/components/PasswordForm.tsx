'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api/api-error';
import { useChangePassword } from '../hooks/useProfile';
import { profileErrorMessage } from '../profile-form';
import { emptyPasswordValues, passwordSchema, type PasswordValues } from '../schemas';

const FIELDS = ['currentPassword', 'newPassword'];

/** Change the password. The API logs every other device out and keeps this one signed in. */
export function PasswordForm() {
  const change = useChangePassword();
  const [done, setDone] = useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema) as unknown as Resolver<PasswordValues>,
    defaultValues: emptyPasswordValues,
  });
  const { register, formState } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setDone(false);
    try {
      await change.mutateAsync({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      form.reset(emptyPasswordValues);
      setDone(true);
    } catch (failure) {
      if (!(failure instanceof ApiError)) throw failure;
      const fields = failure.details.filter((detail) => FIELDS.includes(detail.field));
      fields.forEach((d) => form.setError(d.field as Path<PasswordValues>, { message: d.message }));
      if (fields.length === 0) form.setError('root', { message: profileErrorMessage(failure) });
    }
  });

  return (
    <section aria-labelledby="password-heading" className="space-y-4">
      <h2 id="password-heading" className="text-2xl">
        Change password
      </h2>
      <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-4">
        {errors.root && (
          <p role="alert" className="text-danger">
            {errors.root.message}
          </p>
        )}
        <Input
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <Input
          label="New password (at least 10 characters)"
          type="password"
          autoComplete="new-password"
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <Input
          label="Repeat the new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={isSubmitting}>
            Change password
          </Button>
          {done && (
            <p role="status" className="text-sm text-muted">
              Your password is changed. Your other devices are logged out.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
