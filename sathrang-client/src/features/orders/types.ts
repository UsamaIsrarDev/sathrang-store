import type { OrderAddress } from '@/features/addresses/types';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

/**
 * What the checkout result pages need of an order. A customer's `GET /orders/:number`
 * and a guest's `GET /track-order` both answer with at least this (the first also has
 * the email).
 */
export type OrderProgress = {
  number: number;
  status: OrderStatus;
  currency: string;
  totalCents: number;
  /** Units, not lines. */
  itemCount: number;
  items: { productTitle: string; variantTitle: string; quantity: number }[];
  email?: string;
};

/**
 * `GET /track-order`: where a guest's order is and what is in it. No email, no address, no
 * prices, nothing to pay with. `history` lists each status once, oldest first.
 */
export type TrackedOrder = OrderProgress & {
  placedAt: string;
  carrier: string | null;
  trackingNumber: string | null;
  history: OrderHistoryEntry[];
};

/** One row of `GET /orders`. */
export type OrderSummary = {
  number: number;
  status: OrderStatus;
  currency: string;
  totalCents: number;
  /** Units, not lines. */
  itemCount: number;
  placedAt: string;
};

/** One item of an order, copied when it was bought, so a later price change does not touch it. */
export type OrderItem = {
  productTitle: string;
  variantTitle: string;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
};

/** One status the order reached and when. The API lists each status once. */
export type OrderHistoryEntry = {
  status: OrderStatus;
  createdAt: string;
};

/** `GET /orders/:number` and `POST /orders/:number/cancel`: the whole order, for its owner. */
export type OrderDetail = OrderSummary & {
  email: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  items: OrderItem[];
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress | null;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  payment: { provider: string; status: string } | null;
  history: OrderHistoryEntry[];
  /** True only while the order is awaiting payment. */
  cancellable: boolean;
};
