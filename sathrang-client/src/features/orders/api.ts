import { api } from '@/lib/api/client';
import type { OrderProgress } from './types';

/** `['order', ownerId, number]`: another person's order is never read from this one's cache. */
export const orderKeys = {
  all: ['order'] as const,
  progress: (owner: string, number: number) => ['order', owner, number] as const,
};

/** A logged-in customer's own order. Anyone else's number is `404`. */
export const fetchOrder = (number: number) => api<OrderProgress>(`/orders/${number}`);

/**
 * A guest's order, found by its number and the email it was placed with. A wrong email
 * and an unknown number are the same `404`.
 */
export const trackOrder = (number: number, email: string) =>
  api<OrderProgress>(`/track-order?${new URLSearchParams({ number: String(number), email })}`);
