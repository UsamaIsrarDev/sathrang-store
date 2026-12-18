import type { OrderAddress } from '@/features/addresses/types';
import type { CartLine } from '@/features/cart/types';

/**
 * One address of the order. A customer sends a saved address by id (a new delivery
 * address is saved first). A guest has none saved, so the address travels inside the order.
 */
export type AddressChoice =
  | { kind: 'saved'; addressId: string }
  | { kind: 'inline'; address: OrderAddress };

/** What the customer decided so far. Each step adds to it; `POST /checkout` sends it. */
export type CheckoutDraft = {
  shipping: AddressChoice;
  /** Missing means the order is billed to the shipping address. */
  billing?: AddressChoice;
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

/** What `POST /checkout` takes. Totals are never sent: the API prices the cart itself. */
export type PlaceOrderBody = {
  paymentProvider: 'STRIPE';
  /** A guest's email. A customer's account email is the default. */
  email?: string;
  shippingAddressId?: string;
  shippingAddress?: OrderAddress;
  /** Left out, the API bills the order to the shipping address. */
  billingAddressId?: string;
  billingAddress?: OrderAddress;
  couponCode?: string;
  note?: string;
};

/** What `POST /checkout` answers. The order is saved and its payment is waiting. */
export type PlacedOrder = {
  order: {
    number: number;
    status: string;
    currency: string;
    email: string;
    placedAt: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
  };
  payment: {
    provider: 'STRIPE';
    status: string;
    /** What Stripe needs in the browser to take the payment. */
    clientSecret: string;
  };
};
