'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { priceLabels } from '@/features/catalog/product-price';
import { useWishlistCart } from '../hooks/useWishlistCart';
import type { WishlistEntry } from '../types';

const LINK_BUTTON = 'bg-transparent px-2 text-primary underline hover:bg-transparent';

type Props = { product: WishlistEntry; removing: boolean; onRemove: () => void };

/** One saved product: what it is and costs, Add to cart, and Remove. */
export function WishlistCard({ product, removing, onRemove }: Props) {
  const { price, was } = priceLabels(product);
  const { state, error, isWorking, submit } = useWishlistCart(product.slug);
  const href = `/product/${product.slug}`;

  return (
    <li className="flex flex-col" aria-busy={removing}>
      <Link href={href} className="relative block aspect-square overflow-hidden rounded-md bg-surface">
        {product.image && (
          <Image
            src={product.image.url}
            alt={product.image.alt ?? product.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover"
          />
        )}
        {!product.inStock && (
          <span className="absolute left-2 top-2 rounded-sm bg-surface-raised px-2 py-1 text-xs font-medium">
            Sold out
          </span>
        )}
      </Link>
      {product.brand && <p className="mt-3 text-xs uppercase tracking-wide text-muted">{product.brand.name}</p>}
      <h2 className="mt-1 text-base font-medium">
        <Link href={href} className="underline-offset-2 hover:underline">
          {product.title}
        </Link>
      </h2>
      <p className="mt-1 text-sm">
        <span className={was ? 'font-medium text-danger' : 'font-medium'}>{price}</span>
        {was && (
          <>
            {' '}
            <s className="text-muted">
              <span className="sr-only">Was </span>
              {was}
            </s>
          </>
        )}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
        <Button type="button" onClick={submit} loading={isWorking} disabled={!product.inStock || removing}>
          Add to cart
        </Button>
        <Button type="button" onClick={onRemove} disabled={removing || isWorking} className={LINK_BUTTON}>
          Remove
        </Button>
      </div>

      {state === 'added' && (
        <p role="status" className="mt-2 text-sm text-success">
          Added to your cart.{' '}
          <Link href="/cart" className="underline">
            View cart
          </Link>
        </p>
      )}
      {state === 'choose' && (
        <p role="status" className="mt-2 text-sm text-muted">
          This product has options.{' '}
          <Link href={href} className="text-primary underline">
            Choose one on its page
          </Link>
        </p>
      )}
      {state === 'unavailable' && (
        <p role="status" className="mt-2 text-sm text-muted">
          This product is sold out right now.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
