import type { OrderStatus } from './types';

/** The processing page asks every 2 seconds, for up to 60. */
export const POLL_INTERVAL_MS = 2_000;
export const POLL_LIMIT_MS = 60_000;

const MAX_ORDER_NUMBER = 2_147_483_647;

/** The order number in the address bar, or null when it is missing or not a number. */
export function parseOrderNumber(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= 1 && number <= MAX_ORDER_NUMBER ? number : null;
}

export type PaymentOutcome = 'waiting' | 'paid' | 'closed';

/**
 * Where the payment stands. Only the API's status counts: the browser coming back from
 * Stripe proves nothing. Any status after PAID means it was paid.
 */
export function paymentOutcome(status: OrderStatus): PaymentOutcome {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 'waiting';
    case 'CANCELLED':
    case 'REFUNDED':
      return 'closed';
    default:
      return 'paid';
  }
}

export const PROCESSING_PATH = (number: number) => `/checkout/processing?order=${number}`;
export const SUCCESS_PATH = (number: number) => `/checkout/success?order=${number}`;
