import type { ProductVariant } from './types';

/** The variant named in the address, else the first one in stock, else the first. */
export function selectVariant(variants: ProductVariant[], sku?: string | string[]): ProductVariant {
  const wanted = Array.isArray(sku) ? sku[0] : sku;
  return (
    variants.find((v) => v.sku === wanted) ?? variants.find((v) => v.inStock) ?? variants[0]
  );
}

export function variantHref(slug: string, sku: string): string {
  return `/product/${slug}?${new URLSearchParams({ variant: sku })}`;
}

/** Stock as text, so it never depends on colour alone. */
export function stockLabel({ inStock, stock }: Pick<ProductVariant, 'inStock' | 'stock'>): string {
  if (!inStock) return 'Out of stock';
  return stock < 10 ? `Only ${stock} left` : 'In stock';
}
