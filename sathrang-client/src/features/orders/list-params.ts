import { z } from 'zod';
import { ORDER_STATUSES } from './status';
import type { OrderStatus } from './types';

export const ORDERS_PAGE_SIZE = 10;
export const ORDERS_PATH = '/account/orders';

const schema = z.object({
  // A bad value (page=abc, page=0, an unknown status) falls back instead of failing the page.
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
});

export type OrdersParams = { page: number; status?: OrderStatus };

/** Reads the query string of the orders page. The URL is untrusted input. */
export function parseOrdersParams(query: { get(name: string): string | null }): OrdersParams {
  return schema.parse({
    page: query.get('page') ?? undefined,
    status: query.get('status') ?? undefined,
  });
}

/** The query for `GET /orders`. */
export function ordersQuery(params: OrdersParams): string {
  const query = new URLSearchParams({ page: String(params.page), limit: String(ORDERS_PAGE_SIZE) });
  if (params.status) query.set('status', params.status);
  return query.toString();
}

/** The address of an orders page. Defaults are left out so the address stays short. */
export function ordersHref(params: OrdersParams): string {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.page > 1) query.set('page', String(params.page));
  const text = query.toString();
  return text ? `${ORDERS_PATH}?${text}` : ORDERS_PATH;
}
