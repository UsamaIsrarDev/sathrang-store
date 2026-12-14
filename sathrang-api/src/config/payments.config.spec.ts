import { paymentsConfig } from './payments.config';

describe('paymentsConfig', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  function load(values: Record<string, string> = {}) {
    process.env = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: 'test-only-secret-that-is-at-least-32-chars',
      ...values,
    };
    return paymentsConfig();
  }

  it('has no Stripe settings by default', () => {
    expect(load()).toEqual({
      stripeSecretKey: undefined,
      stripeWebhookSecret: undefined,
    });
  });

  it('reads the Stripe key and the webhook secret', () => {
    expect(
      load({
        STRIPE_SECRET_KEY: 'sk_test_abcdefgh12345678',
        STRIPE_WEBHOOK_SECRET: 'whsec_abcdefgh12345678',
      }),
    ).toEqual({
      stripeSecretKey: 'sk_test_abcdefgh12345678',
      stripeWebhookSecret: 'whsec_abcdefgh12345678',
    });
  });

  it('treats an empty value as not set', () => {
    expect(load({ STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' })).toEqual({
      stripeSecretKey: undefined,
      stripeWebhookSecret: undefined,
    });
  });
});
