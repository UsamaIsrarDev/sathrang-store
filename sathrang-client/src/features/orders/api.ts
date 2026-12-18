import type { PageMeta } from '@/features/catalog/types';
import { api, apiList } from '@/lib/api/client';
import { ordersQuery, type OrdersParams } from './list-params';
import type { OrderProgress, OrderSummary } from './types';

/** `['order', ownerId, number]`: another person's order is never read from this one's cache. */
export const orderKeys = {
  all: ['order'] as const,
  progress: (owner: string, number: number) => ['order', owner, number] as const,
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
  api<OrderProgress>(`/track-order?${new URLSearchParams({ number: String(number), email })}`);

/** The customer's own orders, newest first. */
export const fetchOrders = (params: OrdersParams) =>
  apiList<OrderSummary, PageMeta>(`/orders?${ordersQuery(params)}`);
