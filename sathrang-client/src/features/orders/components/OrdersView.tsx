'use client';

import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { cartErrorMessage } from '@/features/cart/cart-state';
import { useOrders } from '../hooks/useOrders';
import { parseOrdersParams } from '../list-params';
import { statusLabel } from '../status';
import { OrderRow } from './OrderRow';
import { OrdersPagination } from './OrdersPagination';
import { OrderStatusFilter } from './OrderStatusFilter';

/** The customer's orders: a filter, the rows and the pages. */
export function OrdersView() {
  const params = parseOrdersParams(useSearchParams());
  const { orders, meta, isLoading, isUpdating, error, refetch } = useOrders(params);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Your orders</h1>
        <OrderStatusFilter params={params} />
      </div>

      {isLoading && (
        <p role="status" className="text-muted">
          Loading your orders…
        </p>
      )}

      {Boolean(error) && !orders && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">{cartErrorMessage(error)}</p>
          <Button type="button" onClick={refetch}>
            Try again
          </Button>
        </div>
      )}

      {orders && orders.length === 0 && (
        <EmptyState
          title={params.status ? `No ${statusLabel(params.status).toLowerCase()} orders` : 'No orders yet'}
          description={
            params.status ? 'Try another status.' : 'When you place an order, you will find it here.'
          }
          action={params.status ? undefined : { href: '/', label: 'Start shopping' }}
        />
      )}

      {orders && orders.length > 0 && (
        <div aria-busy={isUpdating} className={isUpdating ? 'opacity-60' : undefined}>
          <ul className="space-y-3">
            {orders.map((order) => (
              <OrderRow key={order.number} order={order} />
            ))}
          </ul>
          <OrdersPagination params={params} totalPages={meta?.totalPages ?? 1} />
        </div>
      )}
    </div>
  );
}
