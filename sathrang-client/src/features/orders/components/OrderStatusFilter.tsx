'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { ordersHref, type OrdersParams } from '../list-params';
import { ORDER_STATUSES, statusLabel } from '../status';
import type { OrderStatus } from '../types';

export function OrderStatusFilter({ params }: { params: OrdersParams }) {
  const router = useRouter();
  const id = useId();

  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id}>Show</label>
      <select
        id={id}
        value={params.status ?? ''}
        // A new filter starts again from page 1.
        onChange={(event) =>
          router.push(ordersHref({ page: 1, status: (event.target.value || undefined) as OrderStatus | undefined }))
        }
        className="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3"
      >
        <option value="">All orders</option>
        {ORDER_STATUSES.map((status) => (
          <option key={status} value={status}>
            {statusLabel(status)}
          </option>
        ))}
      </select>
    </div>
  );
}
