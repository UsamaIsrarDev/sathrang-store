import type {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
} from '../../generated/prisma/client';
import type { AddressSnapshot } from '../checkout/order-rules';
import { refundProblem } from './order-refund-rules';
import { nextStatuses } from './order-status-rules';

/** Who made a change, as staff see it. */
export interface HistoryActor {
  id: string;
  email: string;
  name: string;
}

export interface AdminHistoryEntry {
  status: OrderStatus;
  note: string | null;
  /** Empty when the system made the change (a webhook, the expiry sweep). */
  actor: HistoryActor | null;
  createdAt: Date;
}

/** The row of the staff order list. */
export interface AdminOrderSummary {
  id: string;
  number: number;
  status: OrderStatus;
  email: string;
  /** No account: the order was placed as a guest. */
  guest: boolean;
  currency: string;
  totalCents: number;
  itemCount: number;
  placedAt: Date;
  needsRefund: boolean;
}

export interface AdminOrderDetail extends Omit<AdminOrderSummary, 'itemCount'> {
  userId: string | null;
  couponCode: string | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  items: {
    variantId: string | null;
    productTitle: string;
    variantTitle: string;
    sku: string;
    unitPriceCents: number;
    quantity: number;
    totalCents: number;
  }[];
  itemCount: number;
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  /** Every attempt, oldest first. `providerRef` is what to look up in Stripe. */
  payments: {
    id: string;
    provider: PaymentProvider;
    status: PaymentStatus;
    amountCents: number;
    currency: string;
    providerRef: string | null;
    createdAt: Date;
  }[];
  /** Staff notes included, unlike the customer's view. */
  history: AdminHistoryEntry[];
  /** What staff can do next. */
  allowedStatuses: readonly OrderStatus[];
  /** The refund button: money was received and it can be given back now. */
  refundable: boolean;
  updatedAt: Date;
}

interface SummaryRow {
  id: string;
  number: number;
  status: OrderStatus;
  email: string;
  userId: string | null;
  currency: string;
  totalCents: number;
  placedAt: Date;
  items: { quantity: number }[];
  payments: { status: PaymentStatus }[];
}

/**
 * The customer was charged for an order that is cancelled, so money is owed
 * back. It happens when staff cancel a paid order, and when a payment arrives
 * after the order expired. Staff refund it in Stripe; the webhook then marks
 * the payment refunded and this goes away.
 */
export const needsRefund = (
  status: OrderStatus,
  payments: { status: PaymentStatus }[],
): boolean =>
  status === 'CANCELLED' &&
  payments.some((payment) => payment.status === 'CAPTURED');

const countUnits = (items: { quantity: number }[]): number =>
  items.reduce((sum, item) => sum + item.quantity, 0);

export function toAdminSummary(order: SummaryRow): AdminOrderSummary {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    email: order.email,
    guest: order.userId === null,
    currency: order.currency,
    totalCents: order.totalCents,
    itemCount: countUnits(order.items),
    placedAt: order.placedAt,
    needsRefund: needsRefund(order.status, order.payments),
  };
}

export interface AdminOrderRow extends SummaryRow {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  shippingAddress: unknown;
  billingAddress: unknown;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  updatedAt: Date;
  coupon: { code: string } | null;
  items: {
    variantId: string | null;
    productTitle: string;
    variantTitle: string;
    sku: string;
    unitPriceCents: number;
    quantity: number;
    totalCents: number;
  }[];
  payments: {
    id: string;
    provider: PaymentProvider;
    status: PaymentStatus;
    amountCents: number;
    currency: string;
    providerRef: string | null;
    createdAt: Date;
  }[];
  statusHistory: {
    status: OrderStatus;
    note: string | null;
    createdAt: Date;
    actor: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
    } | null;
  }[];
}

export function toAdminDetail(order: AdminOrderRow): AdminOrderDetail {
  const { id, number, status, email, guest, currency, totalCents, placedAt } =
    toAdminSummary(order);
  return {
    id,
    number,
    status,
    email,
    guest,
    currency,
    totalCents,
    placedAt,
    needsRefund: needsRefund(order.status, order.payments),
    userId: order.userId,
    couponCode: order.coupon?.code ?? null,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    shippingCents: order.shippingCents,
    taxCents: order.taxCents,
    items: order.items.map((item) => ({
      variantId: item.variantId,
      productTitle: item.productTitle,
      variantTitle: item.variantTitle,
      sku: item.sku,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      totalCents: item.totalCents,
    })),
    itemCount: countUnits(order.items),
    shippingAddress: order.shippingAddress as AddressSnapshot,
    billingAddress: order.billingAddress as AddressSnapshot,
    note: order.note,
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    // `rawEvent` stays in the database: it is for support, not for the list.
    payments: [...order.payments]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((payment) => ({
        id: payment.id,
        provider: payment.provider,
        status: payment.status,
        amountCents: payment.amountCents,
        currency: payment.currency,
        providerRef: payment.providerRef,
        createdAt: payment.createdAt,
      })),
    history: order.statusHistory.map(({ status, note, actor, createdAt }) => ({
      status,
      note,
      actor: actor
        ? {
            id: actor.id,
            email: actor.email,
            name: `${actor.firstName} ${actor.lastName}`.trim(),
          }
        : null,
      createdAt,
    })),
    allowedStatuses: nextStatuses(order.status),
    refundable: refundProblem(order.status, order.payments) === null,
    updatedAt: order.updatedAt,
  };
}
