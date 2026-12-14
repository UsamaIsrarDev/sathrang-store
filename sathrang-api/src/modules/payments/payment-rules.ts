import type { OrderStatus, PaymentStatus } from '../../generated/prisma/client';

export interface PaymentState {
  status: PaymentStatus;
  amountCents: number;
  currency: string;
}

/** What a verified event does to a payment and its order. */
export type Outcome =
  | { action: 'capture' }
  // The money arrived for an order that was already cancelled (and its stock
  // returned). The payment is recorded as captured and the order is left
  // alone, because the goods were given to someone else: it needs a refund.
  | { action: 'capture-cancelled' }
  | { action: 'fail' }
  | { action: 'refund'; orderRefundable: boolean }
  | { action: 'none'; reason: string }
  // The amount or the currency is not the one we asked for. Nothing is
  // changed, because an order must not be marked paid for a different sum.
  | { action: 'mismatch' };

const REFUNDABLE: readonly OrderStatus[] = [
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
];

/**
 * The same event can arrive twice, late or out of order, so the result
 * depends on where the payment and the order are now, not on the event alone.
 */
export function decide(
  event:
    | { kind: 'succeeded'; amountCents: number; currency: string }
    | { kind: 'failed' }
    | { kind: 'refunded' },
  payment: PaymentState,
  orderStatus: OrderStatus,
): Outcome {
  switch (event.kind) {
    case 'succeeded': {
      // A failed attempt can be retried on the same payment, so FAILED may
      // still succeed. Anything past that has been handled.
      if (payment.status !== 'PENDING' && payment.status !== 'FAILED') {
        return { action: 'none', reason: `payment is ${payment.status}` };
      }
      if (
        event.amountCents !== payment.amountCents ||
        event.currency !== payment.currency
      ) {
        return { action: 'mismatch' };
      }
      if (orderStatus === 'PENDING_PAYMENT') return { action: 'capture' };
      if (orderStatus === 'CANCELLED') return { action: 'capture-cancelled' };
      return { action: 'none', reason: `order is ${orderStatus}` };
    }
    case 'failed':
      // Only a payment that is still waiting fails. A late "failed" after a
      // success must not undo it.
      return payment.status === 'PENDING'
        ? { action: 'fail' }
        : { action: 'none', reason: `payment is ${payment.status}` };
    case 'refunded':
      if (payment.status !== 'CAPTURED') {
        return { action: 'none', reason: `payment is ${payment.status}` };
      }
      return {
        action: 'refund',
        orderRefundable: REFUNDABLE.includes(orderStatus),
      };
  }
}
