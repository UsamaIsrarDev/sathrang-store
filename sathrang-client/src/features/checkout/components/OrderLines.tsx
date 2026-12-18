import { formatPrice } from '@/lib/utils/format-price';
import type { CartLine } from '@/features/cart/types';

/** The items of the order: name, variant, quantity and the price of the line. */
export function OrderLines({ items, currency }: { items: CartLine[]; currency: string }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((line) => (
        <li key={line.id} className="flex justify-between gap-4 py-3 text-sm">
          <div>
            <p className="font-medium">{line.productTitle}</p>
            <p className="text-muted">
              {line.variantTitle} · Qty {line.quantity}
            </p>
          </div>
          <p className="shrink-0">{formatPrice(line.lineTotalCents, currency)}</p>
        </li>
      ))}
    </ul>
  );
}
