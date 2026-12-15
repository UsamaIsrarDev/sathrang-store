import type { OrderStatus } from '../../generated/prisma/client';
import { assertRefundable, refundProblem } from './order-refund-rules';

const charged = [{ status: 'CAPTURED' as const }];

describe('order refund rules', () => {
  it('refunds a cancelled, shipped or delivered order that was charged', () => {
    for (const status of ['CANCELLED', 'SHIPPED', 'DELIVERED'] as const) {
      expect(refundProblem(status, charged)).toBeNull();
    }
  });

  it('wants a paid order cancelled first, so the stock comes back', () => {
    for (const status of ['PAID', 'PROCESSING'] as const) {
      expect(refundProblem(status, charged)).toMatch(/Cancel the order first/);
    }
  });

  it('refuses an order nobody paid for', () => {
    expect(refundProblem('PENDING_PAYMENT', [{ status: 'PENDING' }])).toBe(
      'No payment was received for this order',
    );
    expect(refundProblem('CANCELLED', [{ status: 'FAILED' }])).toBe(
      'No payment was received for this order',
    );
    expect(refundProblem('CANCELLED', [])).toBe(
      'No payment was received for this order',
    );
  });

  it('says so when it is already refunded', () => {
    const statuses: OrderStatus[] = ['REFUNDED', 'CANCELLED'];
    for (const status of statuses) {
      expect(refundProblem(status, [{ status: 'REFUNDED' }])).toBe(
        'This order is already refunded',
      );
    }
  });

  it('throws REFUND_NOT_AVAILABLE as a 422', () => {
    expect.assertions(2);
    try {
      assertRefundable('PAID', charged);
    } catch (error) {
      const e = error as {
        getStatus(): number;
        getResponse(): { error: string };
      };
      expect(e.getStatus()).toBe(422);
      expect(e.getResponse().error).toBe('REFUND_NOT_AVAILABLE');
    }
  });
});
