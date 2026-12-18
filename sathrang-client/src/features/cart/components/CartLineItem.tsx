import Image from 'next/image';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils/format-price';
import { lineProblem, maxQuantity } from '../cart-state';
import type { CartLine } from '../types';
import { QuantityStepper } from './QuantityStepper';

type Props = {
  line: CartLine;
  currency: string;
  busy: boolean;
  onQuantityChange: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
};

export function CartLineItem({ line, currency, busy, onQuantityChange, onRemove }: Props) {
  const problem = lineProblem(line);
  const max = maxQuantity(line.availableQuantity);
  const href = `/product/${line.productSlug}`;

  return (
    <li className="flex gap-4 py-6">
      <div className="relative size-24 shrink-0 overflow-hidden rounded-md bg-surface">
        {line.image && <Image src={line.image} alt="" fill sizes="96px" className="object-cover" />}
      </div>

      <div className="flex flex-1 flex-col gap-2">
        <div className="flex justify-between gap-4">
          <div>
            <h2 className="text-base font-medium">
              <Link href={href} className="hover:underline">
                {line.productTitle}
              </Link>
            </h2>
            <p className="text-sm text-muted">{line.variantTitle}</p>
            <p className="text-sm">{formatPrice(line.unitPriceCents, currency)}</p>
          </div>
          {line.available && (
            <p className="font-medium">{formatPrice(line.lineTotalCents, currency)}</p>
          )}
        </div>

        {problem && (
          <p className="rounded-sm bg-warning-bg px-3 py-2 text-sm text-warning">
            {problem} <span className="block">It is not counted in the subtotal.</span>
          </p>
        )}

        <div className="flex items-center gap-4">
          {line.availableQuantity > 0 && (
            <QuantityStepper
              label={`Quantity of ${line.productTitle}`}
              value={line.quantity}
              max={max}
              disabled={busy}
              // A line above the stock cannot be lowered step by step (the API refuses every
              // step above the stock), so the first step down lands on what is available.
              onChange={(quantity) => onQuantityChange(line.id, Math.min(quantity, max))}
            />
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onRemove(line.id)}
            className="min-h-11 text-sm text-muted underline disabled:opacity-60"
          >
            Remove<span className="sr-only"> {line.productTitle}</span>
          </button>
        </div>
      </div>
    </li>
  );
}
