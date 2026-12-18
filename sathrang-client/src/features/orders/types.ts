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
