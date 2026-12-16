import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/components/LoginForm';

export const metadata: Metadata = { title: 'Log in', robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-3xl">Log in</h1>
      {/* The form reads ?next= from the URL. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
