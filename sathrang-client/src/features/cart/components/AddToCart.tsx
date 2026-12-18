'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { useAddToCart } from '../hooks/useAddToCart';
import { QuantityStepper } from './QuantityStepper';

type Props = { variant: { id: string; inStock: boolean; stock: number } };

/** Put `key={variant.id}` on it, so a new variant starts again at one. */
export function AddToCart({ variant }: Props) {
  const { quantity, max, canAdd, isAdding, added, error, setQuantity, submit } =
    useAddToCart(variant);

  if (!variant.inStock) {
    return (
      <Button type="button" disabled>
        Out of stock
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper label="Quantity" value={quantity} max={max} onChange={setQuantity} />
        <Button type="button" onClick={submit} loading={isAdding} disabled={!canAdd}>
          Add to cart
        </Button>
      </div>
      {added && (
        <p role="status" className="text-sm text-success">
          Added to your cart.{' '}
          <Link href="/cart" className="underline">
            View cart
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
