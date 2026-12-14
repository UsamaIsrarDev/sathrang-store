import { decide, type PaymentState } from './payment-rules';

const payment = (over: Partial<PaymentState> = {}): PaymentState => ({
  status: 'PENDING',
  amountCents: 2696,
  currency: 'EUR',
  ...over,
});
const succeeded = (over: { amountCents?: number; currency?: string } = {}) =>
  ({
    kind: 'succeeded',
    amountCents: 2696,
    currency: 'EUR',
    ...over,
  }) as const;

describe('decide', () => {
  describe('a payment that succeeded', () => {
    it('captures a waiting payment of a waiting order', () => {
      expect(decide(succeeded(), payment(), 'PENDING_PAYMENT')).toEqual({
        action: 'capture',
      });
    });

    it('accepts a retry after a failed attempt', () => {
      expect(
        decide(succeeded(), payment({ status: 'FAILED' }), 'PENDING_PAYMENT'),
      ).toEqual({ action: 'capture' });
    });

    it.each(['CAPTURED', 'REFUNDED', 'AUTHORIZED'] as const)(
      'does nothing for a payment that is already %s',
      (status) => {
        expect(
          decide(succeeded(), payment({ status }), 'PENDING_PAYMENT').action,
        ).toBe('none');
      },
    );

    it('does not accept another amount or currency', () => {
      expect(
        decide(succeeded({ amountCents: 2695 }), payment(), 'PENDING_PAYMENT'),
      ).toEqual({ action: 'mismatch' });
      expect(
        decide(succeeded({ currency: 'USD' }), payment(), 'PENDING_PAYMENT'),
      ).toEqual({ action: 'mismatch' });
    });

    it('records money that arrives for a cancelled order, without paying it', () => {
      expect(decide(succeeded(), payment(), 'CANCELLED')).toEqual({
        action: 'capture-cancelled',
      });
    });

    it('leaves an order that has moved on', () => {
      expect(decide(succeeded(), payment(), 'SHIPPED').action).toBe('none');
    });
  });

  describe('a payment that failed', () => {
    it('fails a waiting payment', () => {
      expect(decide({ kind: 'failed' }, payment(), 'PENDING_PAYMENT')).toEqual({
        action: 'fail',
      });
    });

    it('never undoes a payment that went through', () => {
      expect(
        decide(
          { kind: 'failed' },
          payment({ status: 'CAPTURED' }),
          'PENDING_PAYMENT',
        ).action,
      ).toBe('none');
    });
  });

  describe('a refund', () => {
    it.each(['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const)(
      'refunds a captured payment and the %s order',
      (status) => {
        expect(
          decide({ kind: 'refunded' }, payment({ status: 'CAPTURED' }), status),
        ).toEqual({ action: 'refund', orderRefundable: true });
      },
    );

    it('refunds the payment but not an order that is cancelled', () => {
      expect(
        decide(
          { kind: 'refunded' },
          payment({ status: 'CAPTURED' }),
          'CANCELLED',
        ),
      ).toEqual({ action: 'refund', orderRefundable: false });
    });

    it('ignores a refund of a payment that was never captured', () => {
      expect(
        decide({ kind: 'refunded' }, payment(), 'PENDING_PAYMENT').action,
      ).toBe('none');
    });
  });
});
