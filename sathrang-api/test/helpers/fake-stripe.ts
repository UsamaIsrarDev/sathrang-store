import Stripe from 'stripe';
import { StripePaymentGateway } from '../../src/modules/payments/stripe-payment-gateway';

export const WEBHOOK_SECRET = 'whsec_only_for_the_tests_0123456789';

type Intent = { id: string; client_secret: string };

/**
 * The real Stripe gateway with the network calls replaced. Signature checks and
 * event parsing run the real code, so a webhook test proves the real contract;
 * only "create a payment" and "cancel a payment" are faked.
 */
export function createFakeStripe(
  options: { secretKey?: string; webhookSecret?: string } = {},
) {
  const stripe = new Stripe('sk_test_only_for_the_tests');
  let counter = 0;
  const created: { id: string; amount: number; currency: string }[] = [];
  const cancelled: string[] = [];
  const idempotencyKeys: (string | undefined)[] = [];
  let failing = false;

  jest.spyOn(stripe.paymentIntents, 'create').mockImplementation(((
    params: Stripe.PaymentIntentCreateParams,
    requestOptions?: Stripe.RequestOptions,
  ) => {
    idempotencyKeys.push(requestOptions?.idempotencyKey);
    if (failing) return Promise.reject(new Error('Stripe is down'));
    counter += 1;
    const intent: Intent = {
      id: `pi_test_${counter}`,
      client_secret: `pi_test_${counter}_secret_abc`,
    };
    created.push({
      id: intent.id,
      amount: params.amount,
      currency: params.currency,
    });
    return Promise.resolve(intent);
  }) as never);
  // `refundFails`: `true` is a Stripe outage, `'already'` is Stripe saying the
  // payment is already fully refunded.
  const refunded: { ref: string; key: string | undefined }[] = [];
  let refundFails: boolean | 'already' = false;
  jest.spyOn(stripe.refunds, 'create').mockImplementation(((
    params: Stripe.RefundCreateParams,
    requestOptions?: Stripe.RequestOptions,
  ) => {
    if (refundFails === 'already') {
      return Promise.reject(
        new Stripe.errors.StripeInvalidRequestError({
          type: 'invalid_request_error',
          code: 'charge_already_refunded',
          message: 'Charge has already been refunded.',
        }),
      );
    }
    if (refundFails) return Promise.reject(new Error('Stripe is down'));
    refunded.push({
      ref: params.payment_intent as string,
      key: requestOptions?.idempotencyKey,
    });
    return Promise.resolve({ id: `re_test_${refunded.length}` });
  }) as never);
  // `cancelFails` is the intent status Stripe reports when it refuses to cancel
  // (`succeeded`: the customer just paid). `null` means cancelling works.
  let cancelFails: string | null = null;
  jest.spyOn(stripe.paymentIntents, 'cancel').mockImplementation(((
    id: string,
  ) => {
    if (cancelFails) return Promise.reject(new Error('Cannot cancel'));
    cancelled.push(id);
    return Promise.resolve({ id });
  }) as never);
  jest.spyOn(stripe.paymentIntents, 'retrieve').mockImplementation(((
    id: string,
  ) =>
    Promise.resolve({
      id,
      status: cancelFails ?? 'requires_payment_method',
    })) as never);

  const gateway = new StripePaymentGateway(
    {
      stripeSecretKey: options.secretKey ?? 'sk_test_only_for_the_tests',
      stripeWebhookSecret: options.webhookSecret ?? WEBHOOK_SECRET,
    },
    stripe,
  );

  /** A signed webhook body and its `Stripe-Signature` header. */
  function sign(event: object, secret = WEBHOOK_SECRET) {
    const payload = JSON.stringify(event);
    return {
      payload,
      header: stripe.webhooks.generateTestHeaderString({ payload, secret }),
    };
  }

  return {
    gateway,
    created,
    cancelled,
    idempotencyKeys,
    refunded,
    sign,
    set refundFails(value: boolean | 'already') {
      refundFails = value;
    },
    /** Makes cancelling refuse, as Stripe does for a payment that just went through. */
    set cancelFails(status: string | null) {
      cancelFails = status;
    },
    /** Makes the next payments fail like a Stripe outage. */
    set failing(value: boolean) {
      failing = value;
    },
  };
}

let eventCounter = 0;

/** A `payment_intent.*` event, with only the fields the API reads. */
export function intentEvent(
  type: 'payment_intent.succeeded' | 'payment_intent.payment_failed',
  intent: {
    id: string;
    amount: number;
    currency?: string;
    received?: number;
    failureCode?: string;
  },
) {
  eventCounter += 1;
  return {
    id: `evt_test_${eventCounter}`,
    object: 'event',
    type,
    created: 1_790_000_000,
    data: {
      object: {
        id: intent.id,
        object: 'payment_intent',
        amount: intent.amount,
        amount_received:
          intent.received ??
          (type === 'payment_intent.succeeded' ? intent.amount : 0),
        currency: intent.currency ?? 'eur',
        status:
          type === 'payment_intent.succeeded'
            ? 'succeeded'
            : 'requires_payment_method',
        last_payment_error: intent.failureCode
          ? { code: intent.failureCode }
          : null,
      },
    },
  };
}

/** A `charge.refunded` event for a payment intent. */
export function refundEvent(
  intentId: string,
  options: { amount: number; refunded: number },
) {
  eventCounter += 1;
  return {
    id: `evt_test_${eventCounter}`,
    object: 'event',
    type: 'charge.refunded',
    created: 1_790_000_000,
    data: {
      object: {
        id: `ch_test_${eventCounter}`,
        object: 'charge',
        payment_intent: intentId,
        amount: options.amount,
        amount_refunded: options.refunded,
        refunded: options.refunded === options.amount,
      },
    },
  };
}
