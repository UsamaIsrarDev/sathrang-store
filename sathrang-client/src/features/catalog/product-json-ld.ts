import type { ProductDetail } from './types';

/** Minor units to the decimal text that schema.org expects ("5.90"). */
function amount(cents: number, currency: string): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return (cents / 10 ** digits).toFixed(digits);
}

/** The schema.org description of a product, safe to place inside a <script> tag. */
export function productJsonLd(product: ProductDetail, siteUrl?: string): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.description ?? undefined,
    image: product.images.map((image) => image.url),
    brand: product.brand ? { '@type': 'Brand', name: product.brand.name } : undefined,
    offers: product.variants.map((variant) => ({
      '@type': 'Offer',
      sku: variant.sku,
      price: amount(variant.priceCents, variant.currency),
      priceCurrency: variant.currency,
      availability: `https://schema.org/${variant.inStock ? 'InStock' : 'OutOfStock'}`,
      url: siteUrl ? new URL(`/product/${product.slug}`, siteUrl).href : undefined,
    })),
    aggregateRating:
      product.rating.count > 0
        ? {
            '@type': 'AggregateRating',
            ratingValue: product.rating.average,
            reviewCount: product.rating.count,
          }
        : undefined,
  };
  // "<" is escaped so that text from the database cannot close the script tag.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
