import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrderDetailView } from '@/features/orders/components/OrderDetailView';
import { parseOrderNumber } from '@/features/orders/order-state';

export const metadata: Metadata = { title: 'Your order' };

type Props = { params: Promise<{ number: string }> };

// The number is only known per request, so it is read inside Suspense and the rest of the page can be prerendered.
async function OrderContent({ params }: Props) {
  const { number } = await params;
  // A number that cannot be an order number is shown as "not found" without asking the API.
  return <OrderDetailView number={parseOrderNumber(number)} />;
}

export default function OrderPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-muted">
          Loading your order…
        </p>
      }
    >
      <OrderContent params={params} />
    </Suspense>
  );
}
