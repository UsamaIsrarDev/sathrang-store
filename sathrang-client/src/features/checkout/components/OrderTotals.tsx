import { formatPrice } from '@/lib/utils/format-price';
import { couponLabel, shippingLabel } from '../quote-state';
import type { Quote } from '../types';

/** Subtotal, discount, shipping, tax and total. Every number is the API's. */
export function OrderTotals({ quote }: { quote: Quote }) {
  const money = (cents: number) => formatPrice(cents, quote.currency);

  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between">
        <dt>Subtotal</dt>
        <dd>{money(quote.subtotalCents)}</dd>
      </div>
      {quote.discountCents > 0 && (
        <div className="flex justify-between text-success">
          <dt>Discount{quote.coupon && ` ${couponLabel(quote.coupon, quote.currency)}`}</dt>
          <dd>−{money(quote.discountCents)}</dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt>Shipping</dt>
        <dd>{shippingLabel(quote.shippingCents, quote.currency)}</dd>
      </div>
      <div className="flex justify-between">
        <dt>Tax</dt>
        <dd>{money(quote.taxCents)}</dd>
      </div>
      <div className="flex justify-between border-t border-border pt-3 text-base font-medium">
        <dt>Total</dt>
        <dd>{money(quote.totalCents)}</dd>
      </div>
    </dl>
  );
}
