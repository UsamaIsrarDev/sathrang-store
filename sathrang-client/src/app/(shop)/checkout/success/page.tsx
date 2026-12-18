import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SuccessView } from '@/features/checkout/components/SuccessView';

export const metadata: Metadata = {
  title: 'Order confirmed',
  robots: { index: false, follow: false },
};

export default function CheckoutSuccessPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-4xl">Order confirmed</h1>
      <Suspense fallback={<p className="text-muted">Loading your order…</p>}>
        <SuccessView />
      </Suspense>
    </main>
  );
}
