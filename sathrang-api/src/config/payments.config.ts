import { registerAs } from '@nestjs/config';
import { validate } from './env.validation';

/**
 * Typed view of the payment provider settings.
 * Read it with `configService.getOrThrow<PaymentsConfig>('payments')`.
 */
export interface PaymentsConfig {
  /** Without it no payment can be started (the API answers 503). */
  stripeSecretKey?: string;
  /** Without it no webhook can be verified (the API answers 503). */
  stripeWebhookSecret?: string;
}

export const paymentsConfig = registerAs('payments', (): PaymentsConfig => {
  const env = validate(process.env);
  return {
    stripeSecretKey: env.STRIPE_SECRET_KEY,
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
  };
});
