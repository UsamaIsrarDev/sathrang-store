import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, statusLabel, statusTone } from './status';

describe('order status', () => {
  it('has a label for every status', () => {
    expect(ORDER_STATUSES.map(statusLabel)).toEqual([
      'Awaiting payment',
      'Paid',
      'Processing',
      'Shipped',
      'Delivered',
      'Cancelled',
      'Refunded',
    ]);
  });

  it('warns about an unpaid order and welcomes a delivered one', () => {
    expect(statusTone('PENDING_PAYMENT')).toBe('warning');
    expect(statusTone('DELIVERED')).toBe('success');
  });

  it('shows the steps in between as information and the closed ones as neutral', () => {
    for (const status of ['PAID', 'PROCESSING', 'SHIPPED'] as const) {
      expect(statusTone(status)).toBe('info');
    }
    for (const status of ['CANCELLED', 'REFUNDED'] as const) {
      expect(statusTone(status)).toBe('neutral');
    }
  });
});
