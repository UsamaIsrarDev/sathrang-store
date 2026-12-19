import { formatDate } from '@/lib/utils/format-date';
import { formatPrice } from '@/lib/utils/format-price';
import { useFocusWhen } from '@/lib/hooks/useFocusWhen';
import { buildTimeline } from '../detail-state';
import type { TrackedOrder } from '../types';
import { OrderStatusBadge } from './OrderStatusBadge';
import { OrderTimeline } from './OrderTimeline';

/** Where a guest's order is, and what is in it. The API sends nothing else about it. */
export function TrackedOrderResult({ order }: { order: TrackedOrder }) {
  // A new answer replaces the form's old one: the reader is taken to it.
  const heading = useFocusWhen<HTMLHeadingElement>(true);
  const hasTracking = Boolean(order.carrier || order.trackingNumber);

  return (
    <section aria-labelledby="tracked-heading" className="mt-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 id="tracked-heading" ref={heading} tabIndex={-1} className="text-3xl">
            Order #{order.number}
          </h2>
          <p className="text-sm text-muted">Placed on {formatDate(order.placedAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="tracked-status-heading" className="rounded-lg bg-surface p-6">
          <h3 id="tracked-status-heading" className="mb-3 text-xl">
            Status
          </h3>
          <OrderTimeline steps={buildTimeline(order.status, order.history)} />
          {hasTracking && (
            <dl className="mt-4 space-y-1 border-t border-border pt-3 text-sm">
              {order.carrier && (
                <div className="flex gap-2">
                  <dt className="text-muted">Carrier:</dt>
                  <dd>{order.carrier}</dd>
                </div>
              )}
              {order.trackingNumber && (
                <div className="flex gap-2">
                  <dt className="text-muted">Tracking number:</dt>
                  <dd className="break-all">{order.trackingNumber}</dd>
                </div>
              )}
            </dl>
          )}
        </section>

        <section aria-labelledby="tracked-items-heading" className="rounded-lg bg-surface p-6">
          <h3 id="tracked-items-heading" className="text-xl">
            Items
          </h3>
          <ul className="mt-2 divide-y divide-border">
            {order.items.map((item, index) => (
              <li key={index} className="py-3 text-sm">
                <p className="font-medium">{item.productTitle}</p>
                <p className="text-muted">
                  {item.variantTitle} · Qty {item.quantity}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-border pt-3 font-medium">
            <span>Total</span>
            <span>{formatPrice(order.totalCents, order.currency)}</span>
          </p>
        </section>
      </div>
    </section>
  );
}
