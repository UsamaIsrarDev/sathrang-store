import { cartErrorMessage } from '@/features/cart/cart-state';
import { ApiError } from '@/lib/api/api-error';
import { isCartProblem, quoteErrorMessage } from './quote-state';
import type { CheckoutDraft, PlaceOrderBody } from './types';

/**
 * The order the API is asked for. A customer sends a saved address id, a guest sends the
 * address itself. Blank optional parts are left out, never sent empty.
 */
export function toPlaceOrderBody(draft: CheckoutDraft, couponCode?: string): PlaceOrderBody {
  const body: PlaceOrderBody = { paymentProvider: 'STRIPE' };
  if (draft.shipping.kind === 'saved') body.shippingAddressId = draft.shipping.addressId;
  else body.shippingAddress = draft.shipping.address;
  if (draft.email) body.email = draft.email;
  if (couponCode) body.couponCode = couponCode;
  if (draft.note) body.note = draft.note;
  return body;
}

/** Where Stripe sends the browser after the payment. The page there asks the API, not Stripe. */
export function checkoutReturnUrl(origin: string, orderNumber: number): string {
  return `${origin}/checkout/processing?order=${orderNumber}`;
}

/** Stripe's amount is in minor units and its currency in lower case. */
export function elementsCurrency(currency: string): string {
  return currency.toLowerCase();
}

/** The sentence to show when the order could not be placed. */
export function placeOrderErrorMessage(error: unknown): string {
  if (isCartProblem(error)) return quoteErrorMessage(error);
  if (error instanceof ApiError) {
    if (error.error === 'PAYMENTS_UNAVAILABLE') {
      return 'Payments are not available right now. Please try again later.';
    }
    if (error.error === 'INVALID_COUPON' || error.error === 'COUPON_EXPIRED') {
      return `${error.message}. Go back to the review step to change it.`;
    }
    if (error.statusCode === 429) return 'Too many attempts. Please wait a moment and try again.';
    if (error.statusCode === 0) {
      return 'Cannot reach the server. Check your connection and try again.';
    }
    if (error.statusCode === 409) return cartErrorMessage(error);
    // The API names what is wrong with an address or an email in a way a person can read.
    if (error.statusCode === 400 || error.statusCode === 422) return error.message;
  }
  return 'We could not start your payment. Nothing was charged. Please try again.';
}

type StripeProblem = { type?: string; message?: string };

/**
 * Stripe's own sentence for a card or a form problem ("Your card was declined"). It is
 * written for the customer. Any other kind of error gets a general sentence instead.
 */
export function stripeErrorMessage(error: StripeProblem): string {
  if ((error.type === 'card_error' || error.type === 'validation_error') && error.message) {
    return error.message;
  }
  return 'Your payment could not be completed. You were not charged. Please try again.';
}
