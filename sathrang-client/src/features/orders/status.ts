import type { OrderStatus } from './types';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Every status, in the order a customer meets them. The filter lists them like this. */
export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
] as const satisfies readonly OrderStatus[];

/** The words and the colour of each status. One place, so no screen decides its own. */
const STATUS: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'info' },
  PROCESSING: { label: 'Processing', tone: 'info' },
  SHIPPED: { label: 'Shipped', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
};

export const statusLabel = (status: OrderStatus): string => STATUS[status].label;
export const statusTone = (status: OrderStatus): StatusTone => STATUS[status].tone;
