import type { OrderAddress } from '@/features/addresses/types';
import type { CartLine } from '@/features/cart/types';

/**
 * Where the order goes. A customer always sends a saved address (a new one is saved
 * first). A guest has none saved, so the address travels inside the order.
 */
export type ShippingChoice =
  | { kind: 'saved'; addressId: string }
  | { kind: 'inline'; address: OrderAddress };

/** What the customer decided so far. Each step adds to it; `POST /checkout` sends it. */
export type CheckoutDraft = {
  shipping: ShippingChoice;
  /** Only a guest gives one: a customer's account email is the default. */
  email?: string;
  note?: string;
};

export type CheckoutStep = 'address' | 'review' | 'payment';

export type CouponType = 'PERCENT' | 'FIXED';

export type AppliedCoupon = {
  code: string;
  type: CouponType;
  /** A percentage for `PERCENT`, cents for `FIXED`. */
  value: number;
};

/** What `POST /checkout/quote` answers: the cart priced as an order would be. */
export type Quote = {
  items: CartLine[];
  currency: string;
  coupon: AppliedCoupon | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
};
