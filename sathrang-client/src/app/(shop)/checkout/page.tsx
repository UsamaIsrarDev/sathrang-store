import type { Metadata } from 'next';
import { CheckoutView } from '@/features/checkout/components/CheckoutView';

export const metadata: Metadata = {
  title: 'Checkout',
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-4xl">Checkout</h1>
      <CheckoutView />
    </main>
  );
}
