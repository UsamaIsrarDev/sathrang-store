import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import type {
  Brand,
  Category,
  Product,
  ProductImage,
  ProductStatus,
  ProductVariant,
} from '../../../generated/prisma/client';

/**
 * Prisma's `contains` passes `%` and `_` to LIKE as wildcards. A backslash in
 * front makes them plain text, so "100%" finds "100%" and not everything.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** A sale price list needs an original price that is really higher. */
export function assertPricing(
  priceCents: number,
  compareAtCents: number | null | undefined,
  field: string,
): void {
  if (compareAtCents != null && compareAtCents <= priceCents) {
    throw new FieldValidationException(
      field,
      'compareAtCents must be higher than priceCents, or left out',
    );
  }
}

/**
 * A published product that nobody can buy would be an empty page, so
 * publishing needs at least one active variant.
 */
export function assertPublishable(
  status: ProductStatus | undefined,
  variants: { isActive: boolean }[],
): void {
  if (status === 'PUBLISHED' && !variants.some((v) => v.isActive)) {
    throw new FieldValidationException(
      'status',
      'A product needs at least one active variant to be published',
    );
  }
}

/**
 * True when taking one active variant away (switching it off or deleting it)
 * would leave a published product with nothing to buy.
 */
export function leavesNoActiveVariant(
  status: ProductStatus,
  otherActiveVariants: number,
): boolean {
  return status === 'PUBLISHED' && otherActiveVariants === 0;
}

const OPTIONS_MAX_ENTRIES = 10;
const OPTION_KEY_MAX = 30;
const OPTION_VALUE_MAX = 50;

/** `{ "size": "50g", "scent": "Rose" }`: a few short text values. */
export function isVariantOptions(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const entries = Object.entries(value);
  return (
    entries.length > 0 &&
    entries.length <= OPTIONS_MAX_ENTRIES &&
    entries.every(
      ([key, text]) =>
        key.length > 0 &&
        key.length <= OPTION_KEY_MAX &&
        typeof text === 'string' &&
        text.length > 0 &&
        text.length <= OPTION_VALUE_MAX,
    )
  );
}

/** A product with everything staff need to edit it. */
export type AdminProduct = Product & {
  brand: Brand | null;
  category: Category;
  variants: ProductVariant[];
  images: ProductImage[];
};

/** One row of the staff product table. */
export interface AdminProductListItem {
  id: string;
  slug: string;
  title: string;
  status: ProductStatus;
  isFeatured: boolean;
  isNew: boolean;
  brand: { id: string; name: string } | null;
  category: { id: string; name: string };
  image: { url: string; alt: string | null } | null;
  variantCount: number;
  /** Stock of all variants together. */
  totalStock: number;
  /** The cheapest active variant, or `null` when none is active. */
  priceFromCents: number | null;
  /** An active variant is at or below its own low-stock level. */
  lowStock: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toAdminListItem(product: AdminProduct): AdminProductListItem {
  const active = product.variants.filter((v) => v.isActive);
  const image = product.images[0];
  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    status: product.status,
    isFeatured: product.isFeatured,
    isNew: product.isNew,
    brand: product.brand
      ? { id: product.brand.id, name: product.brand.name }
      : null,
    category: { id: product.category.id, name: product.category.name },
    image: image ? { url: image.url, alt: image.alt } : null,
    variantCount: product.variants.length,
    totalStock: product.variants.reduce((sum, v) => sum + v.stock, 0),
    priceFromCents: active.length
      ? Math.min(...active.map((v) => v.priceCents))
      : null,
    lowStock: active.some((v) => v.stock <= v.lowStockAt),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}
