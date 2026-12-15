import type { OrderStatus } from '../../generated/prisma/client';
import {
  assertShippingDetails,
  assertTransition,
  nextStatuses,
  returnsStockOnCancel,
  transitionError,
} from './order-status-rules';

const ALL: OrderStatus[] = [
  'PENDING_PAYMENT',
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
];

describe('order status rules', () => {
  it('follows the fulfilment flow and nothing else', () => {
    expect(nextStatuses('PENDING_PAYMENT')).toEqual(['CANCELLED']);
    expect(nextStatuses('PAID')).toEqual(['PROCESSING', 'CANCELLED']);
    expect(nextStatuses('PROCESSING')).toEqual(['SHIPPED', 'CANCELLED']);
    expect(nextStatuses('SHIPPED')).toEqual(['DELIVERED']);
  });

  it('has no way out of a finished order', () => {
    for (const status of ['DELIVERED', 'CANCELLED', 'REFUNDED'] as const) {
      expect(nextStatuses(status)).toEqual([]);
    }
  });

  it('never lets staff set PAID or REFUNDED, from any status', () => {
    for (const from of ALL) {
      expect(nextStatuses(from)).not.toContain('PAID');
      expect(nextStatuses(from)).not.toContain('REFUNDED');
      expect(transitionError(from, 'PAID')).toMatch(/comes from the payment/);
      expect(transitionError(from, 'REFUNDED')).toMatch(
        /comes from the payment/,
      );
    }
  });

  it('cannot skip a step or go back', () => {
    expect(transitionError('PAID', 'SHIPPED')).toBe(
      'An order that is PAID cannot become SHIPPED',
    );
    expect(transitionError('SHIPPED', 'PROCESSING')).not.toBeNull();
    expect(transitionError('SHIPPED', 'CANCELLED')).not.toBeNull();
    expect(transitionError('DELIVERED', 'PROCESSING')).not.toBeNull();
  });

  it('says so when the order is already there', () => {
    expect(transitionError('PROCESSING', 'PROCESSING')).toBe(
      'The order is already PROCESSING',
    );
  });

  it('allows every listed step', () => {
    for (const from of ALL) {
      for (const to of nextStatuses(from)) {
        expect(transitionError(from, to)).toBeNull();
      }
    }
  });

  it('throws INVALID_STATUS_TRANSITION as a 422', () => {
    expect.assertions(2);
    try {
      assertTransition('CANCELLED', 'PROCESSING');
    } catch (error) {
      const e = error as {
        getStatus(): number;
        getResponse(): { error: string };
      };
      expect(e.getStatus()).toBe(422);
      expect(e.getResponse().error).toBe('INVALID_STATUS_TRANSITION');
    }
  });

  it('gives stock back only for orders that were paid', () => {
    expect(returnsStockOnCancel('PAID')).toBe(true);
    expect(returnsStockOnCancel('PROCESSING')).toBe(true);
    expect(returnsStockOnCancel('PENDING_PAYMENT')).toBe(false);
    expect(returnsStockOnCancel('SHIPPED')).toBe(false);
  });

  describe('shipping details', () => {
    it('needs a carrier and a tracking number to ship', () => {
      expect(() => assertShippingDetails('SHIPPED', {})).toThrow(
        'Validation failed',
      );
      expect(() =>
        assertShippingDetails('SHIPPED', { carrier: 'DHL' }),
      ).toThrow('Validation failed');
      expect(() =>
        assertShippingDetails('SHIPPED', {
          carrier: 'DHL',
          trackingNumber: 'JD01',
        }),
      ).not.toThrow();
    });

    it('accepts details that are already stored', () => {
      expect(() =>
        assertShippingDetails(
          'SHIPPED',
          {},
          { carrier: 'DHL', trackingNumber: 'JD01' },
        ),
      ).not.toThrow();
    });

    it('refuses them for any other status', () => {
      expect(() =>
        assertShippingDetails('PROCESSING', { carrier: 'DHL' }),
      ).toThrow('Validation failed');
      expect(() =>
        assertShippingDetails('CANCELLED', { trackingNumber: 'JD01' }),
      ).toThrow('Validation failed');
      expect(() => assertShippingDetails('PROCESSING', {})).not.toThrow();
    });
  });
});
