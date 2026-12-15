import { UnprocessableEntityException } from '@nestjs/common';
import type { OrderStatus, PaymentStatus } from '../../generated/prisma/client';

/**
 * Why staff cannot refund this order now, or `null` when they can.
 *
 * - There must be a payment that was charged and not yet refunded.
 * - An order that is paid or being prepared is cancelled first: that puts its
 *   stock back. A refund alone would end the order with the goods lost.
 * - A shipped or delivered order, and a cancelled one, can be refunded.
 */
export function refundProblem(
  status: OrderStatus,
  payments: { status: PaymentStatus }[],
): string | null {
  if (!payments.some((payment) => payment.status === 'CAPTURED')) {
    return payments.some((payment) => payment.status === 'REFUNDED')
      ? 'This order is already refunded'
      : 'No payment was received for this order';
  }
  if (status === 'PAID' || status === 'PROCESSING') {
    return 'Cancel the order first, so the stock comes back, then refund it';
  }
  return null;
}

export function assertRefundable(
  status: OrderStatus,
  payments: { status: PaymentStatus }[],
): void {
  const message = refundProblem(status, payments);
  if (message) {
    throw new UnprocessableEntityException({
      error: 'REFUND_NOT_AVAILABLE',
      message,
    });
  }
}
