'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useFocusWhen } from '@/lib/hooks/useFocusWhen';
import { useResetPassword } from '../hooks/useResetPassword';

const LINK_BUTTON =
  'inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover';

export function ResetPasswordForm() {
  const { form, onSubmit, status } = useResetPassword();
  const { errors, isSubmitting } = form.formState;
  const message = useFocusWhen<HTMLHeadingElement>(status !== 'form');

  if (status === 'done') {
    return (
      <div role="status" className="mt-6 space-y-4">
        <h2 ref={message} tabIndex={-1} className="text-2xl">
          Password changed
        </h2>
        <p>Log in with your new password. Every device was logged out, so each one needs to log in again.</p>
        <Link href="/login" className={LINK_BUTTON}>
          Log in
        </Link>
      </div>
    );
  }

  if (status === 'invalid-link') {
    return (
      <div className="mt-6 space-y-4">
        <h2 ref={message} tabIndex={-1} className="text-2xl">
          This link cannot be used
        </h2>
        <p>It may have expired, or it was already used. Ask for a new link and try again.</p>
        <Link href="/forgot-password" className={LINK_BUTTON}>
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
      {errors.root && <p role="alert" className="text-danger">{errors.root.message}</p>}
      <Input
        label="New password (at least 10 characters)"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...form.register('newPassword')}
      />
      <Input
        label="Repeat the new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...form.register('confirmPassword')}
      />
      <Button type="submit" loading={isSubmitting} className="w-full">Save new password</Button>
    </form>
  );
}
