import { ApiError } from '@/lib/api/api-error';
import { parseOrderNumber } from './order-state';

/**
 * The number as a customer types it. The email and the receipt show `#1042`, so a leading
 * `#` is welcome. Anything else that is not a whole number from 1 up is refused.
 */
export function parseTypedOrderNumber(text: string): number | null {
  return parseOrderNumber(text.trim().replace(/^#/, ''));
}

/**
 * The sentence to show when a lookup fails. A wrong email and a number that does not exist are
 * the same `404` on purpose, so the sentence names both and says nothing more.
 */
export function trackErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.statusCode === 404) {
    return 'We could not find an order with that number and email. Check both and try again.';
  }
  if (error.statusCode === 429) {
    const seconds = error.retryAfter ? Math.max(1, Math.ceil(error.retryAfter)) : null;
    return seconds
      ? `Too many attempts. Please try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
      : 'Too many attempts. Please wait a minute and try again.';
  }
  if (error.statusCode === 0) return 'We could not reach the server. Check your connection and try again.';
  return error.message;
}
