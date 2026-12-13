import type {
  Brand,
  Category,
  Product,
  ProductImage,
  ProductVariant,
} from '../../generated/prisma/client';

/** Visitors see "10" for "10 or more", never the exact stock. */
export const STOCK_CAP = 10;

export type ProductWithRelations = Product & {
  brand: Brand | null;
  category: Category;
  /** Active variants only, in display order. At least one. */
  variants: ProductVariant[];
  /** In display order. */
  images: ProductImage[];
};

export interface ProductListItem {
  id: string;
  slug: string;
  title: string;
  brand: { name: string; slug: string } | null;
  category: { name: string; slug: string };
  image: { url: string; alt: string | null } | null;
  priceFromCents: number;
  compareAtFromCents: number | null;
  currency: string;
  inStock: boolean;
  rating: { average: number | null; count: number };
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  origin: string | null;
  images: { url: string; alt: string | null; position: number }[];
  variants: {
    id: string;
    sku: string;
    title: string;
    options: unknown;
    priceCents: number;
    compareAtCents: number | null;
    currency: string;
    inStock: boolean;
    stock: number;
  }[];
}

/** An "original price" that is not higher than the price is not a sale. */
function compareAt(variant: ProductVariant): number | null {
  const { compareAtCents, priceCents } = variant;
  return compareAtCents !== null && compareAtCents > priceCents
    ? compareAtCents
    : null;
}

export function toListItem(product: ProductWithRelations): ProductListItem {
  const cheapest = product.variants.reduce((best, v) =>
    v.priceCents < best.priceCents ? v : best,
  );
  const image = product.images[0];
  const brand = product.brand?.isActive ? product.brand : null;

  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    brand: brand ? { name: brand.name, slug: brand.slug } : null,
    category: { name: product.category.name, slug: product.category.slug },
    image: image ? { url: image.url, alt: image.alt } : null,
    priceFromCents: cheapest.priceCents,
    compareAtFromCents: compareAt(cheapest),
    currency: cheapest.currency,
    inStock: product.variants.some((v) => v.stock > 0),
    // There is no Review model yet (roadmap step 7).
    rating: { average: null, count: 0 },
  };
}

export function toDetail(product: ProductWithRelations): ProductDetail {
  return {
    ...toListItem(product),
    description: product.description,
    origin: product.origin,
    images: product.images.map(({ url, alt, position }) => ({
      url,
      alt,
      position,
    })),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      options: v.options,
      priceCents: v.priceCents,
      compareAtCents: compareAt(v),
      currency: v.currency,
      inStock: v.stock > 0,
      stock: Math.min(v.stock, STOCK_CAP),
    })),
  };
}
