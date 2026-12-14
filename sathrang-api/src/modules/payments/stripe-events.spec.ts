import type Stripe from 'stripe';
import { summaryOf, toPaymentEvent } from './stripe-events';

const event = (type: string, object: object): Stripe.Event =>
  ({
    id: 'evt_1',
    type,
    created: 1_790_000_000,
    data: { object },
  }) as unknown as Stripe.Event;

const intent = {
  id: 'pi_1',
  amount: 2696,
  amount_received: 2696,
  currency: 'eur',
  status: 'succeeded',
  last_payment_error: null,
};

describe('toPaymentEvent', () => {
  it('reads a succeeded payment, with the amount that was collected', () => {
    expect(
      toPaymentEvent(
        event('payment_intent.succeeded', { ...intent, amount_received: 2600 }),
      ),
    ).toEqual({
      kind: 'succeeded',
      eventId: 'evt_1',
      ref: 'pi_1',
      amountCents: 2600,
      currency: 'EUR',
    });
  });

  it('reads a failed payment and the reason', () => {
    expect(
      toPaymentEvent(
        event('payment_intent.payment_failed', {
          ...intent,
          last_payment_error: { code: 'card_declined' },
        }),
      ),
    ).toEqual({
      kind: 'failed',
      eventId: 'evt_1',
      ref: 'pi_1',
      reason: 'card_declined',
    });
  });

  it('reads a full refund', () => {
    expect(
      toPaymentEvent(
        event('charge.refunded', { payment_intent: 'pi_1', refunded: true }),
      ),
    ).toEqual({ kind: 'refunded', eventId: 'evt_1', ref: 'pi_1' });
  });

  it('reads the payment id when Stripe sends the whole object', () => {
    expect(
      toPaymentEvent(
        event('charge.refunded', {
          payment_intent: { id: 'pi_2' },
          refunded: true,
        }),
      ),
    ).toMatchObject({ kind: 'refunded', ref: 'pi_2' });
  });

  it('ignores a partial refund and a charge without a payment', () => {
    expect(
      toPaymentEvent(
        event('charge.refunded', { payment_intent: 'pi_1', refunded: false }),
      ).kind,
    ).toBe('ignored');
    expect(
      toPaymentEvent(
        event('charge.refunded', { payment_intent: null, refunded: true }),
      ).kind,
    ).toBe('ignored');
  });

  it('ignores every other event type', () => {
    expect(toPaymentEvent(event('customer.created', {}))).toEqual({
      kind: 'ignored',
      eventId: 'evt_1',
      type: 'customer.created',
    });
  });
});

describe('summaryOf', () => {
  it('keeps ids, amounts and the failure code only', () => {
    const summary = summaryOf(
      event('payment_intent.payment_failed', {
        ...intent,
        status: 'requires_payment_method',
        last_payment_error: { code: 'card_declined', message: 'secret text' },
        receipt_email: 'anna@example.com',
        client_secret: 'pi_1_secret_x',
      }),
    );
    expect(summary).toEqual({
      id: 'evt_1',
      type: 'payment_intent.payment_failed',
      created: 1_790_000_000,
      objectId: 'pi_1',
      status: 'requires_payment_method',
      amountCents: 2696,
      failureCode: 'card_declined',
    });
  });

  it('summarises a refund', () => {
    expect(
      summaryOf(
        event('charge.refunded', {
          id: 'ch_1',
          amount: 2696,
          amount_refunded: 100,
        }),
      ),
    ).toMatchObject({
      objectId: 'ch_1',
      amountCents: 2696,
      refundedCents: 100,
    });
  });
});
