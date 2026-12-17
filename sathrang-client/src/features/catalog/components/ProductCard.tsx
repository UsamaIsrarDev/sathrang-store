import Image from 'next/image';
import Link from 'next/link';
import { priceLabels } from '../product-price';
import type { ProductListItem } from '../types';

export function ProductCard({ product }: { product: ProductListItem }) {
  const { price, was } = priceLabels(product);
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-md bg-surface">
        {product.image && (
          <Image
            src={product.image.url}
            alt={product.image.alt ?? product.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform group-hover:scale-105"
          />
        )}
        {!product.inStock && (
          <span className="absolute left-2 top-2 rounded-sm bg-surface-raised px-2 py-1 text-xs font-medium">
            Sold out
          </span>
        )}
      </div>
      {product.brand && <p className="mt-3 text-xs uppercase tracking-wide text-muted">{product.brand.name}</p>}
      <h3 className="mt-1 text-base font-medium">
        {/* The whole card is the link, so one tap target covers image and text. */}
        <Link href={`/product/${product.slug}`} className="after:absolute after:inset-0">
          {product.title}
        </Link>
      </h3>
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
    </article>
  );
}
