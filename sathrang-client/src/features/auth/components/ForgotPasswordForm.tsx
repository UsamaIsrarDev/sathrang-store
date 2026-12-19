'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useFocusWhen } from '@/lib/hooks/useFocusWhen';
import { useForgotPassword } from '../hooks/useForgotPassword';

export function ForgotPasswordForm() {
  const { form, onSubmit, sentTo, sendAnother } = useForgotPassword();
  const { errors, isSubmitting } = form.formState;
  const confirmation = useFocusWhen<HTMLHeadingElement>(sentTo !== null);

  if (sentTo !== null) {
    return (
      <div role="status" className="mt-6 space-y-4">
        <h2 ref={confirmation} tabIndex={-1} className="text-2xl">
          Check your email
        </h2>
        <p>
          If an account uses <strong className="break-all">{sentTo}</strong>, we sent it a link to choose a new
          password. The link works once and expires soon.
        </p>
        <p className="text-sm text-muted">
          Nothing there? Look in your spam folder, wait a minute, and then send another link.
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <button type="button" onClick={sendAnother} className="text-primary underline">
            Send another link
          </button>
          <Link href="/login" className="text-primary underline">
            Back to log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
      <p className="text-muted">Enter your email and we will send you a link to choose a new password.</p>
      {errors.root && <p role="alert" className="text-danger">{errors.root.message}</p>}
      <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register('email')} />
      <Button type="submit" loading={isSubmitting} className="w-full">Send reset link</Button>
      <p className="text-sm">
        <Link href="/login" className="text-primary underline">
          Back to log in
        </Link>
      </p>
    </form>
  );
}
