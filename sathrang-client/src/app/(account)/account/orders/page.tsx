import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrdersView } from '@/features/orders/components/OrdersView';

export const metadata: Metadata = { title: 'Your orders' };

export default function OrdersPage() {
  return (
    // The list reads ?status= and ?page= from the address.
    <Suspense fallback={<p className="text-muted">Loading your orders…</p>}>
      <OrdersView />
    </Suspense>
  );
}
