import { shippingLabel } from '@/features/checkout/quote-state';
import { formatPrice } from '@/lib/utils/format-price';
import type { OrderDetail } from '../types';

/** What was bought, at the prices of that day, and how the total is made. Every number is the API's. */
export function OrderItems({ order }: { order: OrderDetail }) {
  const money = (cents: number) => formatPrice(cents, order.currency);

  return (
    <section aria-labelledby="order-items-heading" className="rounded-lg bg-surface p-6">
      <h2 id="order-items-heading" className="text-xl">
        Items
      </h2>
      <ul className="mt-2 divide-y divide-border">
        {order.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-4 py-3 text-sm">
            <div>
              <p className="font-medium">{item.productTitle}</p>
              <p className="text-muted">
                {item.variantTitle} · {money(item.unitPriceCents)} × {item.quantity}
              </p>
            </div>
            <p className="shrink-0">{money(item.totalCents)}</p>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{money(order.subtotalCents)}</dd>
        </div>
        {order.discountCents > 0 && (
          <div className="flex justify-between text-success">
            <dt>Discount</dt>
            <dd>−{money(order.discountCents)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt>Shipping</dt>
          <dd>{shippingLabel(order.shippingCents, order.currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Tax</dt>
          <dd>{money(order.taxCents)}</dd>
        </div>
        <div className="flex justify-between border-t border-border pt-3 text-base font-medium">
          <dt>Total</dt>
          <dd>{money(order.totalCents)}</dd>
        </div>
      </dl>
    </section>
  );
}
