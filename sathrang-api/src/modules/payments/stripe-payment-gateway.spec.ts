import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import Stripe from 'stripe';
import { StripePaymentGateway } from './stripe-payment-gateway';

const SECRET = 'whsec_only_for_the_unit_tests_01';
const config = {
  stripeSecretKey: 'sk_test_only_for_the_tests',
  stripeWebhookSecret: SECRET,
};

function setup() {
  const stripe = new Stripe('sk_test_only_for_the_tests');
  const create = jest.spyOn(stripe.paymentIntents, 'create');
  const cancel = jest.spyOn(stripe.paymentIntents, 'cancel');
  return {
    stripe,
    create,
    cancel,
    gateway: new StripePaymentGateway(config, stripe),
  };
}

const payment = {
  paymentId: 'p1',
  orderNumber: 1042,
  amountCents: 2696,
  currency: 'EUR',
};

describe('StripePaymentGateway', () => {
  describe('what is set up', () => {
    it('can charge only with an API key, and verify only with both', () => {
      expect(new StripePaymentGateway({}).canCharge()).toBe(false);
      expect(new StripePaymentGateway({}).canVerifyWebhooks()).toBe(false);
      const keyOnly = new StripePaymentGateway({
        stripeSecretKey: config.stripeSecretKey,
      });
      expect(keyOnly.canCharge()).toBe(true);
      expect(keyOnly.canVerifyWebhooks()).toBe(false);
      expect(new StripePaymentGateway(config).canVerifyWebhooks()).toBe(true);
    });
  });

  describe('start', () => {
    it('creates a payment for the exact amount with a retry-safe key', async () => {
      const { gateway, create } = setup();
      create.mockResolvedValue({
        id: 'pi_1',
        client_secret: 'pi_1_secret_x',
      } as never);

      await expect(gateway.start(payment)).resolves.toEqual({
        ref: 'pi_1',
        clientSecret: 'pi_1_secret_x',
      });
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 2696,
          currency: 'eur',
          metadata: { orderNumber: '1042', paymentId: 'p1' },
        }),
        { idempotencyKey: 'payment-p1' },
      );
    });

    it('answers 502 without Stripe details when Stripe fails', async () => {
      const { gateway, create } = setup();
      create.mockRejectedValue(new Error('sk_test_leaked_key is invalid'));

      const error = await gateway.start(payment).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadGatewayException);
      expect(
        JSON.stringify((error as BadGatewayException).getResponse()),
      ).not.toContain('sk_test_leaked_key');
    });

    it('answers 502 when Stripe returns no client secret', async () => {
      const { gateway, create } = setup();
      create.mockResolvedValue({ id: 'pi_1', client_secret: null } as never);
      await expect(gateway.start(payment)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });

    it('answers 503 without an API key', async () => {
      await expect(
        new StripePaymentGateway({}).start(payment),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('cancel', () => {
    it('cancels the payment', async () => {
      const { gateway, cancel } = setup();
      cancel.mockResolvedValue({} as never);
      await expect(gateway.cancel('pi_1')).resolves.toBe(true);
      expect(cancel).toHaveBeenCalledWith('pi_1');
    });

    it('counts a payment that was already cancelled as cancelled', async () => {
      const { stripe, gateway, cancel } = setup();
      cancel.mockRejectedValue(new Error('already cancelled'));
      jest
        .spyOn(stripe.paymentIntents, 'retrieve')
        .mockResolvedValue({ status: 'canceled' } as never);
      await expect(gateway.cancel('pi_1')).resolves.toBe(true);
    });

    it('says no when the payment has just gone through', async () => {
      const { stripe, gateway, cancel } = setup();
      cancel.mockRejectedValue(new Error('already succeeded'));
      jest
        .spyOn(stripe.paymentIntents, 'retrieve')
        .mockResolvedValue({ status: 'succeeded' } as never);
      await expect(gateway.cancel('pi_1')).resolves.toBe(false);
    });

    it('never throws, and says no when Stripe cannot be reached', async () => {
      const { stripe, gateway, cancel } = setup();
      cancel.mockRejectedValue(new Error('network'));
      jest
        .spyOn(stripe.paymentIntents, 'retrieve')
        .mockRejectedValue(new Error('network'));
      await expect(gateway.cancel('pi_1')).resolves.toBe(false);
    });

    it('says no without an API key', async () => {
      await expect(new StripePaymentGateway({}).cancel('pi_1')).resolves.toBe(
        false,
      );
    });
  });

  describe('refund', () => {
    it('refunds the whole payment with a retry-safe key', async () => {
      const { stripe, gateway } = setup();
      const create = jest
        .spyOn(stripe.refunds, 'create')
        .mockResolvedValue({ id: 're_1' } as never);
      await expect(
        gateway.refund('pi_1', 'refund-p1'),
      ).resolves.toBeUndefined();
      expect(create).toHaveBeenCalledWith(
        { payment_intent: 'pi_1', reason: 'requested_by_customer' },
        { idempotencyKey: 'refund-p1' },
      );
    });

    it('counts a payment that is already refunded as done', async () => {
      const { stripe, gateway } = setup();
      jest.spyOn(stripe.refunds, 'create').mockRejectedValue(
        new Stripe.errors.StripeInvalidRequestError({
          type: 'invalid_request_error',
          code: 'charge_already_refunded',
          message: 'Charge has already been refunded.',
        }),
      );
      await expect(gateway.refund('pi_1', 'k')).resolves.toBeUndefined();
    });

    it('answers 502 without Stripe details when Stripe fails', async () => {
      const { stripe, gateway } = setup();
      jest
        .spyOn(stripe.refunds, 'create')
        .mockRejectedValue(new Error('sk_test_secret leaked in a message'));
      const error = await gateway.refund('pi_1', 'k').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadGatewayException);
      expect(
        JSON.stringify((error as BadGatewayException).getResponse()),
      ).not.toContain('sk_test');
    });

    it('answers 503 without an API key', async () => {
      await expect(
        new StripePaymentGateway({}).refund('pi_1', 'k'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('verify', () => {
    const body = (type = 'payment_intent.succeeded') =>
      JSON.stringify({
        id: 'evt_1',
        object: 'event',
        type,
        created: 1_790_000_000,
        data: {
          object: {
            id: 'pi_1',
            amount: 100,
            amount_received: 100,
            currency: 'eur',
            status: 'succeeded',
          },
        },
      });
    const sign = (payload: string, secret = SECRET) =>
      new Stripe('sk_test_x').webhooks.generateTestHeaderString({
        payload,
        secret,
      });

    it('reads an event with a valid signature', () => {
      const { gateway } = setup();
      const payload = body();
      const { event, summary } = gateway.verify(
        Buffer.from(payload),
        sign(payload),
      );
      expect(event).toMatchObject({ kind: 'succeeded', ref: 'pi_1' });
      expect(summary).toMatchObject({ id: 'evt_1' });
    });

    it('refuses a wrong, a missing and a changed signature', () => {
      const { gateway } = setup();
      const payload = body();
      expect(() =>
        gateway.verify(
          Buffer.from(payload),
          sign(payload, 'whsec_other_secret_0123'),
        ),
      ).toThrow(BadRequestException);
      expect(() => gateway.verify(Buffer.from(payload), undefined)).toThrow(
        BadRequestException,
      );
      expect(() => gateway.verify(undefined, sign(payload))).toThrow(
        BadRequestException,
      );
      expect(() =>
        gateway.verify(Buffer.from(`${payload} `), sign(payload)),
      ).toThrow(BadRequestException);
    });

    it('answers 503 without a signing secret', () => {
      const gateway = new StripePaymentGateway({
        stripeSecretKey: config.stripeSecretKey,
      });
      expect(() => gateway.verify(Buffer.from('{}'), 't=1,v1=a')).toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
