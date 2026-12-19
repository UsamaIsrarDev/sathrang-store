'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { login } from '../api';
import { useAuthForm } from '../hooks/useAuthForm';
import { loginSchema } from '../schemas';

export function LoginForm() {
  const { form, onSubmit, next } = useAuthForm(loginSchema, login, { email: '', password: '' });
  const { errors, isSubmitting } = form.formState;

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
      {errors.root && <p role="alert" className="text-danger">{errors.root.message}</p>}
      <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register('email')} />
      <Input label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...form.register('password')} />
      <p className="text-sm">
        <Link href="/forgot-password" className="text-primary underline">
          Forgot your password?
        </Link>
      </p>
      <Button type="submit" loading={isSubmitting} className="w-full">Log in</Button>
      <p className="text-sm">
        New here?{' '}
        <Link href={`/register?next=${encodeURIComponent(next)}`} className="text-primary underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
