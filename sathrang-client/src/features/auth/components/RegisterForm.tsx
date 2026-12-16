'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { register } from '../api';
import { useAuthForm } from '../hooks/useAuthForm';
import { registerSchema } from '../schemas';

export function RegisterForm() {
  const { form, onSubmit, next } = useAuthForm(registerSchema, register, {
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
      {errors.root && <p role="alert" className="text-danger">{errors.root.message}</p>}
      <Input label="First name" autoComplete="given-name" error={errors.firstName?.message} {...form.register('firstName')} />
      <Input label="Last name" autoComplete="family-name" error={errors.lastName?.message} {...form.register('lastName')} />
      <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register('email')} />
      <Input label="Password" type="password" autoComplete="new-password" error={errors.password?.message} {...form.register('password')} />
      <Button type="submit" loading={isSubmitting} className="w-full">Create account</Button>
      <p className="text-sm">
        Have an account?{' '}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-primary underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
