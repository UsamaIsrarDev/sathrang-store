import type { PageMeta } from '@/features/catalog/types';
import { api, apiList } from '@/lib/api/client';
import { ordersQuery, type OrdersParams } from './list-params';
import type { OrderDetail, OrderProgress, OrderSummary, TrackedOrder } from './types';

/** `['order', ownerId, number]`: another person's order is never read from this one's cache. */
export const orderKeys = {
  all: ['order'] as const,
  progress: (owner: string, number: number) => ['order', owner, number] as const,
  /** The whole order. Its own key, because it holds more than the progress read does. */
  detail: (owner: string, number: number) => ['order', owner, 'detail', number] as const,
  /** Every page and filter of the list, for one owner. */
  lists: (owner: string) => ['order', owner, 'list'] as const,
  list: (owner: string, params: OrdersParams) =>
    ['order', owner, 'list', params.status ?? null, params.page] as const,
};

/** A logged-in customer's own order. Anyone else's number is `404`. */
export const fetchOrder = (number: number) => api<OrderProgress>(`/orders/${number}`);

/**
 * A guest's order, found by its number and the email it was placed with. A wrong email
 * and an unknown number are the same `404`.
 */
export const trackOrder = (number: number, email: string) =>
  api<TrackedOrder>(`/track-order?${new URLSearchParams({ number: String(number), email })}`);

/** The customer's own orders, newest first. */
export const fetchOrders = (params: OrdersParams) =>
  apiList<OrderSummary, PageMeta>(`/orders?${ordersQuery(params)}`);

/** The whole order of the logged-in customer. Anyone else's number is `404`. */
export const fetchOrderDetail = (number: number) => api<OrderDetail>(`/orders/${number}`);

/**
 * Cancels an order that still waits for its payment. The API answers with the order as it
 * is now, also when it was already cancelled (a second click, or the expiry got there first).
 */
export const cancelOrder = (number: number) =>
  api<OrderDetail>(`/orders/${number}/cancel`, { method: 'POST' });
