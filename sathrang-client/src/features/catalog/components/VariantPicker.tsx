import Link from 'next/link';
import type { ProductVariant } from '../types';
import { variantHref } from '../variants';

type Props = { slug: string; variants: ProductVariant[]; selected: ProductVariant };

/** Links, not buttons: the choice lives in the address and works without JavaScript. */
export function VariantPicker({ slug, variants, selected }: Props) {
  if (variants.length < 2) return null;
  return (
    <nav aria-label="Options">
      <ul className="flex flex-wrap gap-2">
        {variants.map((variant) => (
          <li key={variant.id}>
            <Link
              href={variantHref(slug, variant.sku)}
              replace
              scroll={false}
              aria-current={variant.id === selected.id ? 'true' : undefined}
              className={`inline-flex min-h-11 items-center rounded-md border px-4 text-sm ${
                variant.id === selected.id
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-strong hover:bg-surface'
              }`}
            >
              <span className={variant.inStock ? undefined : 'line-through'}>{variant.title}</span>
              {!variant.inStock && <span className="sr-only"> (out of stock)</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
