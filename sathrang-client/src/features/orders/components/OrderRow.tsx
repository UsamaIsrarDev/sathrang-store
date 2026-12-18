import Link from 'next/link';
import { formatDate } from '@/lib/utils/format-date';
import { formatPrice } from '@/lib/utils/format-price';
import type { OrderSummary } from '../types';
import { OrderStatusBadge } from './OrderStatusBadge';

/** One order: its number (a link to the order), the date, the units and the total. */
export function OrderRow({ order }: { order: OrderSummary }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg bg-surface p-4">
      <div className="space-y-1">
        <Link href={`/account/orders/${order.number}`} className="font-medium underline">
          Order #{order.number}
        </Link>
        <p className="text-sm text-muted">
          {formatDate(order.placedAt)} · {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
        </p>
      </div>
      <div className="flex items-center gap-4">
        <OrderStatusBadge status={order.status} />
        <p className="font-medium">{formatPrice(order.totalCents, order.currency)}</p>
      </div>
    </li>
  );
}
