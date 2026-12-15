import {
  BadGatewayException,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import Stripe from 'stripe';
import type { PaymentsConfig } from '../../config/payments.config';
import {
  PaymentGateway,
  type NewPayment,
  type StartedPayment,
  type VerifiedEvent,
} from './payment-gateway';
import { summaryOf, toPaymentEvent } from './stripe-events';

const invalidSignature = () =>
  new BadRequestException({
    error: 'INVALID_SIGNATURE',
    message: 'The webhook signature is not valid',
  });

export class StripePaymentGateway extends PaymentGateway {
  private readonly logger = new Logger(StripePaymentGateway.name);
  private readonly client: Stripe | null;

  /** `client` is only for a test, which replaces the network calls. */
  constructor(
    private readonly config: PaymentsConfig,
    client?: Stripe,
  ) {
    super();
    this.client =
      client ??
      (config.stripeSecretKey
        ? new Stripe(config.stripeSecretKey, {
            // A slow Stripe must not hold a customer's checkout for long.
            timeout: 10_000,
            maxNetworkRetries: 1,
          })
        : null);
  }

  canCharge(): boolean {
    return this.client !== null;
  }

  canVerifyWebhooks(): boolean {
    return this.client !== null && Boolean(this.config.stripeWebhookSecret);
  }

  async start(payment: NewPayment): Promise<StartedPayment> {
    const client = this.requireClient();
    try {
      const intent = await client.paymentIntents.create(
        {
          amount: payment.amountCents,
          currency: payment.currency.toLowerCase(),
          automatic_payment_methods: { enabled: true },
          description: `Sathrang order ${payment.orderNumber}`,
          metadata: {
            orderNumber: String(payment.orderNumber),
            paymentId: payment.paymentId,
          },
        },
        // A retried request must not make a second payment for one order.
        { idempotencyKey: `payment-${payment.paymentId}` },
      );
      if (!intent.client_secret) {
        throw new Error('Stripe returned no client secret');
      }
      return { ref: intent.id, clientSecret: intent.client_secret };
    } catch (error) {
      // The details (keys, account, request) stay in the log.
      this.logger.error(
        `Could not start the payment of order ${payment.orderNumber}: ${describe(error)}`,
      );
      throw new BadGatewayException({
        error: 'PAYMENT_PROVIDER_ERROR',
        message: 'The payment could not be started. Nothing was charged',
      });
    }
  }

  async cancel(ref: string): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.paymentIntents.cancel(ref);
      return true;
    } catch (error) {
      // Stripe refuses to cancel a payment that is already cancelled or that
      // has just succeeded. Only the first is a success for us.
      try {
        const intent = await this.client.paymentIntents.retrieve(ref);
        if (intent.status === 'canceled') return true;
      } catch {
        // Handled below: the state is unknown, so it counts as not cancelled.
      }
      this.logger.warn(`Could not cancel ${ref}: ${describe(error)}`);
      return false;
    }
  }

  async refund(ref: string, key: string): Promise<void> {
    const client = this.requireClient();
    try {
      await client.refunds.create(
        { payment_intent: ref, reason: 'requested_by_customer' },
        { idempotencyKey: key },
      );
    } catch (error) {
      // Stripe's own answer for a payment that is already fully refunded.
      if (
        error instanceof Stripe.errors.StripeError &&
        error.code === 'charge_already_refunded'
      ) {
        return;
      }
      this.logger.error(`Could not refund ${ref}: ${describe(error)}`);
      throw new BadGatewayException({
        error: 'PAYMENT_PROVIDER_ERROR',
        message: 'The refund could not be made. Nothing was refunded',
      });
    }
  }

  verify(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): VerifiedEvent {
    const secret = this.config.stripeWebhookSecret;
    if (!this.client || !secret) {
      throw new ServiceUnavailableException({
        error: 'WEBHOOKS_UNAVAILABLE',
        message: 'Stripe webhooks are not set up',
      });
    }
    if (!rawBody || !signature) throw invalidSignature();

    let event: Stripe.Event;
    try {
      event = this.client.webhooks.constructEvent(rawBody, signature, secret);
    } catch {
      throw invalidSignature();
    }
    return { event: toPaymentEvent(event), summary: summaryOf(event) };
  }

  private requireClient(): Stripe {
    if (!this.client) {
      throw new ServiceUnavailableException({
        error: 'PAYMENTS_UNAVAILABLE',
        message: 'Payments are not available right now',
      });
    }
    return this.client;
  }
}

function describe(error: unknown): string {
  if (error instanceof Stripe.errors.StripeError) {
    return `${error.type} ${error.code ?? ''} (request ${error.requestId ?? 'unknown'})`.trim();
  }
  return error instanceof Error ? error.message : String(error);
}
