import { UnprocessableEntityException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { OrderStatus } from '../../generated/prisma/client';

/**
 * Where staff can move an order from each status. `PAID` and `REFUNDED` are
 * not here on purpose: they only come from the payment provider (the webhook),
 * so nobody can mark an order paid without money, or refunded without a refund.
 * An order that is shipped can no longer be cancelled; a return is its own flow.
 */
const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
};

/** The statuses staff can choose next. Shown to the admin as the buttons. */
export const nextStatuses = (from: OrderStatus): readonly OrderStatus[] =>
  NEXT[from];

/** Cancelling these gives the stock back; they were paid, so it is a return. */
export const returnsStockOnCancel = (status: OrderStatus): boolean =>
  status === 'PAID' || status === 'PROCESSING';

/** Why `from` cannot become `to`, or `null` when it can. */
export function transitionError(
  from: OrderStatus,
  to: OrderStatus,
): string | null {
  if (NEXT[from].includes(to)) return null;
  if (to === 'PAID' || to === 'REFUNDED') {
    return `An order cannot be set to ${to} by hand: it comes from the payment`;
  }
  return from === to
    ? `The order is already ${from}`
    : `An order that is ${from} cannot become ${to}`;
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  const message = transitionError(from, to);
  if (message) {
    throw new UnprocessableEntityException({
      error: 'INVALID_STATUS_TRANSITION',
      message,
    });
  }
}

export interface ShippingDetails {
  carrier?: string | null;
  trackingNumber?: string | null;
}

/**
 * Carrier and tracking number belong to shipping. They are required to ship
 * (the customer needs them) and refused for any other change, so a typo in a
 * status change cannot overwrite them.
 */
export function assertShippingDetails(
  to: OrderStatus,
  sent: ShippingDetails,
  stored: ShippingDetails = {},
): void {
  if (to !== 'SHIPPED') {
    for (const field of ['carrier', 'trackingNumber'] as const) {
      if (sent[field] !== undefined && sent[field] !== null) {
        throw new FieldValidationException(
          field,
          `${field} is only sent when the order is shipped`,
        );
      }
    }
    return;
  }
  for (const field of ['carrier', 'trackingNumber'] as const) {
    if (!(sent[field] ?? stored[field])) {
      throw new FieldValidationException(
        field,
        `${field} is needed to ship an order`,
      );
    }
  }
}

/** What the history shows when staff did not write a note. */
export const DEFAULT_NOTE: Partial<Record<OrderStatus, string>> = {
  PROCESSING: 'Order is being prepared',
  SHIPPED: 'Order shipped',
  DELIVERED: 'Order delivered',
  CANCELLED: 'Cancelled by staff',
};

/** A shipment exists from the moment the order is shipped. */
export const canCorrectTracking = (status: OrderStatus): boolean =>
  status === 'SHIPPED' || status === 'DELIVERED';

export interface Tracking {
  carrier: string | null;
  trackingNumber: string | null;
}

/**
 * The tracking details after a correction, or a `422` when it cannot be made:
 * the order has no shipment yet (or never will), nothing was sent, or what was
 * sent is what is stored. A field that is left out keeps its stored value.
 */
export function correctedTracking(
  status: OrderStatus,
  sent: ShippingDetails,
  stored: Tracking,
): Tracking {
  if (!canCorrectTracking(status)) {
    throw new UnprocessableEntityException({
      error: 'TRACKING_NOT_AVAILABLE',
      message:
        status === 'PAID' || status === 'PROCESSING'
          ? 'Tracking is set when the order is shipped'
          : `An order that is ${status} has no shipment to correct`,
    });
  }
  if (!sent.carrier && !sent.trackingNumber) {
    throw new FieldValidationException(
      'trackingNumber',
      'Send a carrier or a tracking number to correct',
    );
  }
  const next: Tracking = {
    carrier: sent.carrier ?? stored.carrier,
    trackingNumber: sent.trackingNumber ?? stored.trackingNumber,
  };
  if (
    next.carrier === stored.carrier &&
    next.trackingNumber === stored.trackingNumber
  ) {
    throw new UnprocessableEntityException({
      error: 'TRACKING_UNCHANGED',
      message: 'The order already has these tracking details',
    });
  }
  return next;
}

/** What the history says about a correction: the old and the new details. */
export function trackingNote(
  from: Tracking,
  to: Tracking,
  note?: string,
): string {
  const show = ({ carrier, trackingNumber }: Tracking) =>
    `${carrier ?? '-'} ${trackingNumber ?? '-'}`;
  const change = `Tracking changed from ${show(from)} to ${show(to)}`;
  return note ? `${change}. ${note}` : change;
}
