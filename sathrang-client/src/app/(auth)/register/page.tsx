import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterForm } from '@/features/auth/components/RegisterForm';

export const metadata: Metadata = { title: 'Create account', robots: { index: false } };

export default function RegisterPage() {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-3xl">Create account</h1>
      {/* The form reads ?next= from the URL. */}
      <Suspense>
        <RegisterForm />
      </Suspense>
    </main>
  );
}
