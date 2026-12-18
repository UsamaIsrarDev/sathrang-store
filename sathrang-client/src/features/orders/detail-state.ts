import type { OrderAddress } from '@/features/addresses/types';
import { ApiError } from '@/lib/api/api-error';
import { statusLabel } from './status';
import type { OrderHistoryEntry, OrderStatus } from './types';

/** The steps of an order that goes all the way, in the order they happen. */
const FLOW = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const satisfies readonly OrderStatus[];

export type TimelineStep = {
  status: OrderStatus;
  label: string;
  /** When the order reached this status. Missing for a step that has not happened yet. */
  date?: string;
  state: 'done' | 'current' | 'upcoming';
};

/**
 * The status timeline of an order. An open order shows the whole road with what is still
 * to come. A closed one (cancelled, refunded) shows only what really happened, because the
 * road ended early.
 */
export function buildTimeline(status: OrderStatus, history: OrderHistoryEntry[]): TimelineStep[] {
  const reached = new Map<OrderStatus, string>();
  // The API sends each status once, but the order of the list is not relied on.
  for (const entry of [...history].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!reached.has(entry.status)) reached.set(entry.status, entry.createdAt);
  }

  const current = FLOW.findIndex((step) => step === status);
  if (current === -1) {
    const steps: OrderStatus[] = [...reached.keys()].filter((step) => step !== status);
    steps.push(status);
    return steps.map((step) => ({
      status: step,
      label: statusLabel(step),
      date: reached.get(step),
      state: step === status ? 'current' : 'done',
    }));
  }

  return FLOW.map((step, index) => ({
    status: step,
    label: statusLabel(step),
    date: reached.get(step),
    state: index < current ? 'done' : index === current ? 'current' : 'upcoming',
  }));
}

/** `DHL · JD0146000012345`, or null when the order has no tracking yet. */
export function trackingLabel(carrier: string | null, trackingNumber: string | null): string | null {
  return [carrier, trackingNumber].filter(Boolean).join(' · ') || null;
}

const addressKey = (address: OrderAddress) =>
  [address.fullName, address.line1, address.line2, address.city, address.postalCode, address.region, address.country]
    .map((part) => (part ?? '').trim().toLowerCase())
    .join('|');

/** The billing address, only when it is not the same place as the shipping address. */
export function separateBilling(shipping: OrderAddress, billing: OrderAddress | null): OrderAddress | null {
  if (!billing) return null;
  return addressKey(billing) === addressKey(shipping) ? null : billing;
}

/** The sentence to show when cancelling fails. */
export function cancelErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 409 && error.error === 'PAYMENT_IN_PROGRESS') {
    return 'Your payment is being processed right now, so the order could not be cancelled. Wait a moment and check the order, or try again.';
  }
  if (error.statusCode === 422) return 'This order can no longer be cancelled.';
  if (error.statusCode === 404) return 'We could not find that order.';
  if (error.statusCode === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  return error.message;
}
