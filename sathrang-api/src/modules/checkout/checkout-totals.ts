import type { CouponType } from '../../generated/prisma/client';
import type { ShippingSettings, TaxSettings } from '../settings/settings.types';

export interface Discount {
  type: CouponType;
  /** Percent or cents, depending on `type`. */
  value: number;
}

export interface Totals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

/** Never more than the subtotal, so a total cannot go below shipping. */
export function discountFor(
  subtotalCents: number,
  discount: Discount | null,
): number {
  if (!discount) return 0;
  const amount =
    discount.type === 'PERCENT'
      ? Math.round((subtotalCents * discount.value) / 100)
      : discount.value;
  return Math.min(amount, subtotalCents);
}

/**
 * The one place where an order is priced. Both free shipping and tax use the
 * subtotal after the discount, and shipping is not taxed.
 */
export function calculateTotals(
  subtotalCents: number,
  discount: Discount | null,
  shipping: ShippingSettings,
  tax: TaxSettings,
): Totals {
  const discountCents = discountFor(subtotalCents, discount);
  const goodsCents = subtotalCents - discountCents;
  const free =
    shipping.freeOverCents !== null && goodsCents >= shipping.freeOverCents;
  const shippingCents = free ? 0 : shipping.flatRateCents;
  const taxCents = Math.round((goodsCents * tax.rateBasisPoints) / 10_000);

  return {
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents: goodsCents + shippingCents + taxCents,
  };
}
