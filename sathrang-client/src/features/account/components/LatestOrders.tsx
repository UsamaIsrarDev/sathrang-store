'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { cartErrorMessage } from '@/features/cart/cart-state';
import { OrderRow } from '@/features/orders/components/OrderRow';
import { ORDERS_PATH } from '@/features/orders/list-params';
import { useOrders } from '@/features/orders/hooks/useOrders';
import { latestOrders } from '../account-state';

/**
 * The newest orders. It reads the first page of the orders list, which the list page then
 * finds in the cache, and shows the first few rows of it.
 */
export function LatestOrders() {
  const { orders, isLoading, error, refetch } = useOrders({ page: 1 });

  return (
    <section aria-labelledby="latest-orders-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="latest-orders-heading" className="text-2xl">
          Latest orders
        </h2>
        {orders && orders.length > 0 && (
          <Link href={ORDERS_PATH} className="text-sm text-primary underline">
            View all orders
          </Link>
        )}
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
        <p className="text-muted">
          No orders yet.{' '}
          <Link href="/" className="text-primary underline">
            Start shopping
          </Link>
        </p>
      )}

      {orders && orders.length > 0 && (
        <ul className="space-y-3">
          {latestOrders(orders).map((order) => (
            <OrderRow key={order.number} order={order} />
          ))}
        </ul>
      )}
    </section>
  );
}
