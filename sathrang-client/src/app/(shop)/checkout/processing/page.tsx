import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProcessingView } from '@/features/checkout/components/ProcessingView';

export const metadata: Metadata = {
  title: 'Confirming your payment',
  robots: { index: false, follow: false },
};

export default function CheckoutProcessingPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-4xl">Confirming your payment</h1>
      <Suspense fallback={<p className="text-muted">Checking your order…</p>}>
        <ProcessingView />
      </Suspense>
    </main>
  );
}
