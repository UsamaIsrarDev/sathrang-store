import type { Metadata } from 'next';
import { CartView } from '@/features/cart/components/CartView';

export const metadata: Metadata = {
  title: 'Your cart',
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-4xl">Your cart</h1>
      <CartView />
    </main>
  );
}
