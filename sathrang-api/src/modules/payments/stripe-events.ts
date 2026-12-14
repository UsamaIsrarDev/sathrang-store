import type Stripe from 'stripe';
import type { EventSummary, PaymentEvent } from './payment-gateway';

/**
 * Turns a Stripe event into the few things the API acts on. Everything else is
 * `ignored`, never an error: Stripe must get `200` for an event we do not need.
 */
export function toPaymentEvent(event: Stripe.Event): PaymentEvent {
  const eventId = event.id;
  switch (event.type) {
    case 'payment_intent.succeeded': {
      const intent = event.data.object;
      return {
        kind: 'succeeded',
        eventId,
        ref: intent.id,
        // What was really collected, not what was asked for.
        amountCents: intent.amount_received,
        currency: intent.currency.toUpperCase(),
      };
    }
    case 'payment_intent.payment_failed': {
      const intent = event.data.object;
      return {
        kind: 'failed',
        eventId,
        ref: intent.id,
        reason: intent.last_payment_error?.code ?? null,
      };
    }
    case 'charge.refunded': {
      const charge = event.data.object;
      const ref =
        typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : charge.payment_intent?.id;
      // `refunded` is true only when the whole charge is refunded. A partial
      // refund leaves the order as it is.
      if (!ref || !charge.refunded) {
        return { kind: 'ignored', eventId, type: event.type };
      }
      return { kind: 'refunded', eventId, ref };
    }
    default:
      return { kind: 'ignored', eventId, type: event.type };
  }
}

/**
 * What is kept on the payment: ids, amounts and the failure code. Not the
 * whole event, which carries card and billing details we have no use for.
 */
export function summaryOf(event: Stripe.Event): EventSummary {
  const summary: EventSummary = {
    id: event.id,
    type: event.type,
    created: event.created,
  };
  switch (event.type) {
    case 'payment_intent.succeeded':
    case 'payment_intent.payment_failed': {
      const intent = event.data.object;
      summary['objectId'] = intent.id;
      summary['status'] = intent.status;
      summary['amountCents'] = intent.amount;
      summary['failureCode'] = intent.last_payment_error?.code ?? null;
      break;
    }
    case 'charge.refunded': {
      const charge = event.data.object;
      summary['objectId'] = charge.id;
      summary['amountCents'] = charge.amount;
      summary['refundedCents'] = charge.amount_refunded;
      break;
    }
    default:
      break;
  }
  return summary;
}
