import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetPasswordForm } from '@/features/auth/components/ResetPasswordForm';

export const metadata: Metadata = { title: 'Reset password', robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-3xl">Reset your password</h1>
      {/* The form reads ?token= from the link in the email. */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
