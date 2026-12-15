import type { OrderStatus } from '../../generated/prisma/client';
import type { AddressSnapshot } from '../checkout/order-rules';
import type { MailJob } from './mail-jobs';

/** What an order email is written from. */
export interface OrderMailData {
  number: number;
  status: OrderStatus;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  shippingAddress: AddressSnapshot;
  carrier: string | null;
  trackingNumber: string | null;
  items: {
    productTitle: string;
    variantTitle: string;
    unitPriceCents: number;
    quantity: number;
    totalCents: number;
  }[];
}

export interface OrderMail {
  subject: string;
  text: string;
}

const SENDABLE: Record<MailJob['type'], readonly OrderStatus[]> = {
  // Not for an order that was cancelled or refunded before the job ran: "thank
  // you for your order" would contradict what the customer already knows.
  'order-paid': ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'],
  'order-shipped': ['SHIPPED', 'DELIVERED'],
  'tracking-corrected': ['SHIPPED', 'DELIVERED'],
};

/**
 * Whether the email still makes sense for the order as it is now. A retry can
 * run minutes after the change that asked for it.
 */
export function shouldSend(type: MailJob['type'], status: OrderStatus) {
  return SENDABLE[type].includes(status);
}

export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).format(
    cents / 100,
  );
}

function summary(order: OrderMailData): string[] {
  const money = (cents: number) => formatMoney(cents, order.currency);
  const lines = ['Items'];
  for (const item of order.items) {
    lines.push(
      `- ${item.quantity} x ${item.productTitle} (${item.variantTitle}): ${money(item.totalCents)}`,
    );
  }
  lines.push('', `Subtotal: ${money(order.subtotalCents)}`);
  if (order.discountCents > 0) {
    lines.push(`Discount: -${money(order.discountCents)}`);
  }
  lines.push(`Shipping: ${money(order.shippingCents)}`);
  if (order.taxCents > 0) lines.push(`Tax: ${money(order.taxCents)}`);
  lines.push(`Total: ${money(order.totalCents)}`);
  return lines;
}

function address(a: AddressSnapshot): string[] {
  const place = [a.postalCode, a.city].join(' ');
  return [
    a.fullName,
    a.line1,
    ...(a.line2 ? [a.line2] : []),
    ...(a.region ? [`${place}, ${a.region}`] : [place]),
    a.country,
  ];
}

function tracking(order: OrderMailData): string[] {
  const lines: string[] = [];
  if (order.carrier) lines.push(`Carrier: ${order.carrier}`);
  if (order.trackingNumber)
    lines.push(`Tracking number: ${order.trackingNumber}`);
  return lines;
}

const TRACK_HINT =
  'You can follow your order any time with its number and this email address.';

/**
 * Plain text on purpose (see `MailService`): a product title or a name can
 * never turn into markup. The subject holds only the order number, so nothing
 * a customer typed can reach a header.
 */
export function buildOrderMail(
  type: MailJob['type'],
  order: OrderMailData,
): OrderMail {
  const greeting = `Hello ${order.shippingAddress.fullName},`;
  switch (type) {
    case 'order-paid':
      return {
        subject: `Your Sathrang order #${order.number} is confirmed`,
        text: [
          greeting,
          '',
          `Thank you for your order. We received your payment for order #${order.number}.`,
          '',
          ...summary(order),
          '',
          'Shipping to',
          ...address(order.shippingAddress),
          '',
          'We will email you again when it ships.',
          TRACK_HINT,
        ].join('\n'),
      };
    case 'order-shipped':
      return {
        subject: `Your Sathrang order #${order.number} has shipped`,
        text: [
          greeting,
          '',
          `Good news: order #${order.number} is on its way.`,
          '',
          ...tracking(order),
          '',
          'Shipping to',
          ...address(order.shippingAddress),
          '',
          TRACK_HINT,
        ].join('\n'),
      };
    case 'tracking-corrected':
      return {
        subject: `New tracking details for order #${order.number}`,
        text: [
          greeting,
          '',
          `We corrected the tracking details of order #${order.number}. Please use these instead of the ones we sent before:`,
          '',
          ...tracking(order),
          '',
          TRACK_HINT,
        ].join('\n'),
      };
  }
}
