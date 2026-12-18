import type { Metadata } from 'next';
import { OrderDetailView } from '@/features/orders/components/OrderDetailView';
import { parseOrderNumber } from '@/features/orders/order-state';

export const metadata: Metadata = { title: 'Your order' };

type Props = { params: Promise<{ number: string }> };

export default async function OrderPage({ params }: Props) {
  const { number } = await params;
  // A number that cannot be an order number is shown as "not found" without asking the API.
  return <OrderDetailView number={parseOrderNumber(number)} />;
}
