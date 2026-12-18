import { loadStripe, type Stripe } from '@stripe/stripe-js';

let stripe: Promise<Stripe | null> | undefined;

/** Without a key there is no card payment, and the checkout says so. */
export function isStripeConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
}

/**
 * Stripe.js, loaded once and only when the payment step asks for it, so no other page
 * pays for it. `NEXT_PUBLIC_` variables must be read by this exact name to reach the browser.
 */
export function getStripe(): Promise<Stripe | null> | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) return null;
  stripe ??= loadStripe(key);
  return stripe;
}
