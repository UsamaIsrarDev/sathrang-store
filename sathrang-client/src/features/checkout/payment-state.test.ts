import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import {
  checkoutReturnUrl,
  elementsCurrency,
  placeOrderErrorMessage,
  stripeErrorMessage,
  toPlaceOrderBody,
} from './payment-state';
import type { CheckoutDraft } from './types';

const address = {
  fullName: 'Ayesha Khan',
  line1: 'Via Roma 1',
  city: 'Milano',
  postalCode: '20121',
  country: 'IT',
};

describe('toPlaceOrderBody', () => {
  it('sends a saved address by id, for a customer', () => {
    const draft: CheckoutDraft = { shipping: { kind: 'saved', addressId: 'a-1' } };
    expect(toPlaceOrderBody(draft)).toEqual({ paymentProvider: 'STRIPE', shippingAddressId: 'a-1' });
  });

  it('sends the address itself, with the email, for a guest', () => {
    const draft: CheckoutDraft = {
      shipping: { kind: 'inline', address },
      email: 'guest@example.com',
    };
    expect(toPlaceOrderBody(draft)).toEqual({
      paymentProvider: 'STRIPE',
      shippingAddress: address,
      email: 'guest@example.com',
    });
  });

  it('adds the coupon and the note only when there are some', () => {
    const draft: CheckoutDraft = { shipping: { kind: 'saved', addressId: 'a-1' }, note: 'Ring twice' };
    expect(toPlaceOrderBody(draft, 'WELCOME10')).toEqual({
      paymentProvider: 'STRIPE',
      shippingAddressId: 'a-1',
      couponCode: 'WELCOME10',
      note: 'Ring twice',
    });
  });

  it('bills to the shipping address when there is no billing address', () => {
    const body = toPlaceOrderBody({ shipping: { kind: 'saved', addressId: 'a-1' } });
    expect(body).not.toHaveProperty('billingAddressId');
    expect(body).not.toHaveProperty('billingAddress');
  });

  it('sends a saved billing address by id', () => {
    const draft: CheckoutDraft = {
      shipping: { kind: 'saved', addressId: 'a-1' },
      billing: { kind: 'saved', addressId: 'a-2' },
    };
    expect(toPlaceOrderBody(draft)).toEqual({
      paymentProvider: 'STRIPE',
      shippingAddressId: 'a-1',
      billingAddressId: 'a-2',
    });
  });

  it('sends a typed billing address itself, never together with an id', () => {
    const billing = { ...address, fullName: 'Studio Khan Srl', city: 'Torino' };
    const draft: CheckoutDraft = {
      shipping: { kind: 'saved', addressId: 'a-1' },
      billing: { kind: 'inline', address: billing },
    };
    const body = toPlaceOrderBody(draft);
    expect(body.billingAddress).toEqual(billing);
    expect(body).not.toHaveProperty('billingAddressId');
  });

  it('lets a guest bill to a typed address that differs from the delivery one', () => {
    const billing = { ...address, city: 'Torino' };
    const draft: CheckoutDraft = {
      shipping: { kind: 'inline', address },
      billing: { kind: 'inline', address: billing },
      email: 'guest@example.com',
    };
    expect(toPlaceOrderBody(draft)).toEqual({
      paymentProvider: 'STRIPE',
      shippingAddress: address,
      billingAddress: billing,
      email: 'guest@example.com',
    });
  });

  it('never sends totals', () => {
    const body = toPlaceOrderBody({ shipping: { kind: 'saved', addressId: 'a-1' } });
    expect(Object.keys(body).some((key) => key.endsWith('Cents'))).toBe(false);
  });
});

describe('checkoutReturnUrl', () => {
  it('points at the processing page with the order number', () => {
    expect(checkoutReturnUrl('https://shop.example', 1042)).toBe(
      'https://shop.example/checkout/processing?order=1042',
    );
  });
});

describe('elementsCurrency', () => {
  it('writes the currency in lower case, as Stripe wants it', () => {
    expect(elementsCurrency('EUR')).toBe('eur');
  });
});

describe('placeOrderErrorMessage', () => {
  it('sends a changed cart back to the cart', () => {
    const error = new ApiError(409, 'OUT_OF_STOCK', 'Some items cannot be bought', [
      { available: 1 } as unknown as { field: string; message: string },
    ]);
    expect(placeOrderErrorMessage(error)).toBe('Only 1 available. Go back to your cart to fix it.');
    expect(placeOrderErrorMessage(new ApiError(400, 'EMPTY_CART', 'The cart is empty'))).toBe(
      'Your cart is empty.',
    );
  });

  it('says when payments are switched off', () => {
    const error = new ApiError(503, 'PAYMENTS_UNAVAILABLE', 'Payments are not available right now');
    expect(placeOrderErrorMessage(error)).toBe(
      'Payments are not available right now. Please try again later.',
    );
  });

  it('points a coupon problem at the review step', () => {
    const error = new ApiError(422, 'COUPON_EXPIRED', 'This code has expired');
    expect(placeOrderErrorMessage(error)).toBe(
      'This code has expired. Go back to the review step to change it.',
    );
  });

  it('explains a rate limit and a lost connection', () => {
    expect(placeOrderErrorMessage(new ApiError(429, 'THROTTLED', 'x'))).toBe(
      'Too many attempts. Please wait a moment and try again.',
    );
    expect(placeOrderErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(
      'Cannot reach the server. Check your connection and try again.',
    );
  });

  it('shows the API sentence for a bad address or email', () => {
    const error = new ApiError(422, 'VALIDATION_ERROR', 'A shipping address is required');
    expect(placeOrderErrorMessage(error)).toBe('A shipping address is required');
  });

  it('says which address the API refused', () => {
    const billing = new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', [
      { field: 'billingAddress.country', message: 'country must be a valid country code' },
    ]);
    expect(placeOrderErrorMessage(billing)).toBe('Billing address: country must be a valid country code');
    const shipping = new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', [
      { field: 'shippingAddress.city', message: 'city should not be empty' },
    ]);
    expect(placeOrderErrorMessage(shipping)).toBe('Delivery address: city should not be empty');
  });

  it('keeps the API sentence when the failed field is not an address', () => {
    const error = new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', [
      { field: 'email', message: 'email must be an email' },
    ]);
    expect(placeOrderErrorMessage(error)).toBe('Validation failed');
  });

  it('says nothing was charged for an error it does not know', () => {
    expect(placeOrderErrorMessage(new ApiError(500, 'INTERNAL', 'boom'))).toBe(
      'We could not start your payment. Nothing was charged. Please try again.',
    );
    expect(placeOrderErrorMessage(new Error('x'))).toBe(
      'We could not start your payment. Nothing was charged. Please try again.',
    );
  });
});

describe('stripeErrorMessage', () => {
  it('shows the sentence Stripe wrote for a card problem', () => {
    expect(stripeErrorMessage({ type: 'card_error', message: 'Your card was declined.' })).toBe(
      'Your card was declined.',
    );
    expect(stripeErrorMessage({ type: 'validation_error', message: 'Enter a card number.' })).toBe(
      'Enter a card number.',
    );
  });

  it('keeps any other Stripe text away from the customer', () => {
    expect(stripeErrorMessage({ type: 'api_error', message: 'internal detail' })).toBe(
      'Your payment could not be completed. You were not charged. Please try again.',
    );
    expect(stripeErrorMessage({})).toBe(
      'Your payment could not be completed. You were not charged. Please try again.',
    );
  });
});
