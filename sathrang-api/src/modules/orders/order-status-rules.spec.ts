import type { UnprocessableEntityException } from '@nestjs/common';
import type { OrderStatus } from '../../generated/prisma/client';
import {
  assertShippingDetails,
  assertTransition,
  canCorrectTracking,
  correctedTracking,
  nextStatuses,
  returnsStockOnCancel,
  trackingNote,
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

describe('correcting the tracking details', () => {
  const stored = { carrier: 'DHL', trackingNumber: 'JD01' };

  it('is possible once the order is shipped, and not before or after', () => {
    for (const status of ALL) {
      expect(canCorrectTracking(status)).toBe(
        status === 'SHIPPED' || status === 'DELIVERED',
      );
    }
  });

  it('changes what was sent and keeps what was left out', () => {
    expect(
      correctedTracking('SHIPPED', { trackingNumber: 'JD02' }, stored),
    ).toEqual({ carrier: 'DHL', trackingNumber: 'JD02' });
    expect(correctedTracking('DELIVERED', { carrier: 'UPS' }, stored)).toEqual({
      carrier: 'UPS',
      trackingNumber: 'JD01',
    });
    expect(
      correctedTracking(
        'SHIPPED',
        { carrier: 'UPS', trackingNumber: '1Z9' },
        stored,
      ),
    ).toEqual({ carrier: 'UPS', trackingNumber: '1Z9' });
  });

  it('explains why an order that is not shipped has nothing to correct', () => {
    expect(() =>
      correctedTracking('PROCESSING', { carrier: 'UPS' }, stored),
    ).toThrow('Tracking is set when the order is shipped');
    expect(() =>
      correctedTracking('CANCELLED', { carrier: 'UPS' }, stored),
    ).toThrow('An order that is CANCELLED has no shipment to correct');
  });

  it('throws TRACKING_NOT_AVAILABLE as a 422', () => {
    try {
      correctedTracking('PAID', { carrier: 'UPS' }, stored);
      throw new Error('should have thrown');
    } catch (error) {
      expect((error as UnprocessableEntityException).getStatus()).toBe(422);
      expect(
        (error as UnprocessableEntityException).getResponse(),
      ).toMatchObject({ error: 'TRACKING_NOT_AVAILABLE' });
    }
  });

  it('wants at least one field', () => {
    expect(() => correctedTracking('SHIPPED', {}, stored)).toThrow(
      'Validation failed',
    );
  });

  it('refuses details that are already the stored ones', () => {
    expect(() =>
      correctedTracking('SHIPPED', { trackingNumber: 'JD01' }, stored),
    ).toThrow('The order already has these tracking details');
    expect(() =>
      correctedTracking(
        'SHIPPED',
        { carrier: 'DHL', trackingNumber: 'JD01' },
        stored,
      ),
    ).toThrow('already has these');
  });

  it('writes the old and new details, then the staff note', () => {
    const to = { carrier: 'DHL', trackingNumber: 'JD02' };
    expect(trackingNote(stored, to)).toBe(
      'Tracking changed from DHL JD01 to DHL JD02',
    );
    expect(trackingNote(stored, to, 'Typo')).toBe(
      'Tracking changed from DHL JD01 to DHL JD02. Typo',
    );
    expect(trackingNote({ carrier: null, trackingNumber: null }, to)).toBe(
      'Tracking changed from - - to DHL JD02',
    );
  });
});
