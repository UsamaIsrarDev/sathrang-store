'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { addressLines } from '@/features/checkout/checkout-state';
import { cartErrorMessage } from '@/features/cart/cart-state';
import { formatDate } from '@/lib/utils/format-date';
import { buildTimeline, separateBilling, trackingLabel } from '../detail-state';
import { useCancelOrder } from '../hooks/useCancelOrder';
import { useOrderDetail } from '../hooks/useOrderDetail';
import { ORDERS_PATH } from '../list-params';
import { CancelOrderDialog } from './CancelOrderDialog';
import { OrderItems } from './OrderItems';
import { OrderStatusBadge } from './OrderStatusBadge';
import { OrderTimeline } from './OrderTimeline';

const BACK_LINK = (
  <Link href={ORDERS_PATH} className="text-sm underline">
    ← All orders
  </Link>
);

function AddressBlock({ title, lines }: { title: string; lines: string[] }) {
  return (
    <section aria-label={title} className="rounded-lg bg-surface p-6">
      <h2 className="text-xl">{title}</h2>
      <div className="mt-2">
        {lines.map((line, index) => (
          <p key={index} className={index === 0 ? 'font-medium' : 'text-sm'}>
            {line}
          </p>
        ))}
      </div>
    </section>
  );
}

/** One order of the customer: items, addresses, totals, where it has been, and Cancel while unpaid. */
export function OrderDetailView({ number }: { number: number | null }) {
  const { order, isLoading, notFound, error, refetch } = useOrderDetail(number);
  const cancel = useCancelOrder(number ?? 0);
  const [confirming, setConfirming] = useState(false);

  if (number === null || notFound) {
    return (
      <div className="space-y-6">
        {BACK_LINK}
        <EmptyState
          title="We could not find that order"
          description="Check the number, or look for it in your orders."
          action={{ href: ORDERS_PATH, label: 'Your orders' }}
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <p role="status" className="text-muted">
        Loading your order…
      </p>
    );
  }

  if (!order) {
    return (
      <div className="space-y-6">
        {BACK_LINK}
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-danger">{cartErrorMessage(error)}</p>
          <Button type="button" onClick={refetch}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const billing = separateBilling(order.shippingAddress, order.billingAddress);
  const tracking = trackingLabel(order.carrier, order.trackingNumber);
  const justCancelled = cancel.isSuccess && order.status === 'CANCELLED';

  const closeDialog = () => {
    setConfirming(false);
    cancel.reset();
  };

  return (
    <div className="space-y-6">
      {BACK_LINK}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-4xl">Order #{order.number}</h1>
          <p className="text-sm text-muted">Placed on {formatDate(order.placedAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {justCancelled && (
        <p role="status" className="rounded-lg bg-success-bg p-4 text-sm text-success">
          Your order is cancelled. You were not charged.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <OrderItems order={order} />
          {order.note && (
            <section aria-label="Your note" className="rounded-lg bg-surface p-6">
              <h2 className="text-xl">Your note</h2>
              <p className="mt-2 text-sm">{order.note}</p>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section aria-labelledby="timeline-heading" className="rounded-lg bg-surface p-6">
            <h2 id="timeline-heading" className="mb-3 text-xl">
              Status
            </h2>
            <OrderTimeline steps={buildTimeline(order.status, order.history)} />
            {tracking && (
              <p className="mt-4 border-t border-border pt-3 text-sm">
                <span className="text-muted">Tracking: </span>
                {tracking}
              </p>
            )}
          </section>

          <AddressBlock title="Shipping address" lines={addressLines(order.shippingAddress)} />
          {billing && <AddressBlock title="Billing address" lines={addressLines(billing)} />}

          {order.cancellable && (
            <Button
              type="button"
              onClick={() => setConfirming(true)}
              className="w-full border border-danger bg-transparent text-danger hover:bg-danger-bg"
            >
              Cancel order
            </Button>
          )}
        </div>
      </div>

      <CancelOrderDialog
        open={confirming && order.cancellable}
        number={order.number}
        isCancelling={cancel.isPending}
        error={cancel.error}
        onConfirm={() =>
          cancel.mutate(undefined, {
            // The order is cancelled: the dialog has nothing left to ask.
            onSuccess: () => setConfirming(false),
          })
        }
        onClose={closeDialog}
      />
    </div>
  );
}
