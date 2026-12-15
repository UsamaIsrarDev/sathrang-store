import type {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
} from '../../generated/prisma/client';
import type { AddressSnapshot } from '../checkout/order-rules';

/** The row of an order list. */
export interface OrderSummary {
  number: number;
  status: OrderStatus;
  currency: string;
  totalCents: number;
  /** Units, not lines: two shirts and a hat are 3. */
  itemCount: number;
  placedAt: Date;
}

export interface OrderDetail extends OrderSummary {
  email: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  items: {
    productTitle: string;
    variantTitle: string;
    sku: string;
    unitPriceCents: number;
    quantity: number;
    totalCents: number;
  }[];
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  /** The newest payment attempt. Never includes anything to pay with. */
  payment: { provider: PaymentProvider; status: PaymentStatus } | null;
  /** When each status was reached. Staff notes stay out of the customer view. */
  history: { status: OrderStatus; createdAt: Date }[];
  /** The customer can still cancel it themselves. */
  cancellable: boolean;
}

export interface OrderRow {
  number: number;
  status: OrderStatus;
  currency: string;
  totalCents: number;
  placedAt: Date;
  email: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  shippingAddress: unknown;
  billingAddress: unknown;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  items: {
    productTitle: string;
    variantTitle: string;
    sku: string;
    unitPriceCents: number;
    quantity: number;
    totalCents: number;
  }[];
  payments: {
    provider: PaymentProvider;
    status: PaymentStatus;
    createdAt: Date;
  }[];
  statusHistory: { status: OrderStatus; createdAt: Date }[];
}

/**
 * When each status was reached. A row that repeats the status before it (the
 * note that a cancelled order was refunded) is for staff, not a new status.
 */
export function statusTimeline(
  history: { status: OrderStatus; createdAt: Date }[],
): { status: OrderStatus; createdAt: Date }[] {
  return history
    .filter((entry, index) => entry.status !== history[index - 1]?.status)
    .map(({ status, createdAt }) => ({ status, createdAt }));
}

/** An order can be cancelled by the customer only before it is paid. */
export const isCancellable = (status: OrderStatus): boolean =>
  status === 'PENDING_PAYMENT';

export function toSummary(
  order: Pick<
    OrderRow,
    'number' | 'status' | 'currency' | 'totalCents' | 'placedAt'
  > & { items: { quantity: number }[] },
): OrderSummary {
  return {
    number: order.number,
    status: order.status,
    currency: order.currency,
    totalCents: order.totalCents,
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    placedAt: order.placedAt,
  };
}

export function toDetail(order: OrderRow): OrderDetail {
  const [latest] = [...order.payments].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  return {
    ...toSummary(order),
    email: order.email,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    shippingCents: order.shippingCents,
    taxCents: order.taxCents,
    items: order.items.map((item) => ({
      productTitle: item.productTitle,
      variantTitle: item.variantTitle,
      sku: item.sku,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      totalCents: item.totalCents,
    })),
    // Stored as a copy of the address at purchase time (see order-rules).
    shippingAddress: order.shippingAddress as AddressSnapshot,
    billingAddress: order.billingAddress as AddressSnapshot,
    note: order.note,
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    payment: latest
      ? { provider: latest.provider, status: latest.status }
      : null,
    history: statusTimeline(order.statusHistory),
    cancellable: isCancellable(order.status),
  };
}

/**
 * What a visitor gets for an order they found with its number and email:
 * where it is and what is in it. No address, no email, no payment.
 */
export interface TrackedOrder extends OrderSummary {
  items: { productTitle: string; variantTitle: string; quantity: number }[];
  carrier: string | null;
  trackingNumber: string | null;
  history: { status: OrderStatus; createdAt: Date }[];
}

export function toTracking(
  order: Pick<
    OrderRow,
    | 'number'
    | 'status'
    | 'currency'
    | 'totalCents'
    | 'placedAt'
    | 'carrier'
    | 'trackingNumber'
    | 'statusHistory'
  > & {
    items: { productTitle: string; variantTitle: string; quantity: number }[];
  },
): TrackedOrder {
  return {
    ...toSummary(order),
    items: order.items.map(({ productTitle, variantTitle, quantity }) => ({
      productTitle,
      variantTitle,
      quantity,
    })),
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    history: statusTimeline(order.statusHistory),
  };
}
