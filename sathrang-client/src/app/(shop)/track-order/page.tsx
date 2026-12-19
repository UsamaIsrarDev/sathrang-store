import type { Metadata } from 'next';
import { TrackOrderView } from '@/features/orders/components/TrackOrderView';

export const metadata: Metadata = {
  title: 'Track your order',
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 text-4xl">Track your order</h1>
      <TrackOrderView />
    </main>
  );
}
