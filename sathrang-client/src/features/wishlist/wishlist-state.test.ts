import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { cartPlan, isSaved, WISHLIST_LIMIT, wishlistErrorMessage } from './wishlist-state';

describe('isSaved', () => {
  it('finds a product in the saved list', () => {
    expect(isSaved([{ id: 'a' }, { id: 'b' }], 'b')).toBe(true);
    expect(isSaved([{ id: 'a' }], 'b')).toBe(false);
    expect(isSaved([], 'a')).toBe(false);
  });
});

describe('cartPlan', () => {
  it('adds the only variant when it is in stock', () => {
    expect(cartPlan([{ id: 'v1', inStock: true }])).toEqual({ kind: 'add', variantId: 'v1' });
  });
  it('cannot add a product with nothing in stock', () => {
    expect(cartPlan([{ id: 'v1', inStock: false }])).toEqual({ kind: 'unavailable' });
    expect(cartPlan([])).toEqual({ kind: 'unavailable' });
    expect(
      cartPlan([
        { id: 'v1', inStock: false },
        { id: 'v2', inStock: false },
      ]),
    ).toEqual({ kind: 'unavailable' });
  });
  it('leaves the choice to the customer when there are several variants', () => {
    expect(
      cartPlan([
        { id: 'v1', inStock: true },
        { id: 'v2', inStock: true },
      ]),
    ).toEqual({ kind: 'choose' });
  });
  it('does not pick for the customer even when only one of several is in stock', () => {
    expect(
      cartPlan([
        { id: 'v1', inStock: false },
        { id: 'v2', inStock: true },
      ]),
    ).toEqual({ kind: 'choose' });
  });
});

describe('wishlistErrorMessage', () => {
  it('has a general sentence for what is not an API error', () => {
    expect(wishlistErrorMessage(new Error('x'))).toBe('Something went wrong. Please try again.');
  });
  it('names the limit', () => {
    const error = new ApiError(409, 'WISHLIST_LIMIT_REACHED', 'x');
    expect(wishlistErrorMessage(error)).toBe(`You can save up to ${WISHLIST_LIMIT} products. Remove one to save another.`);
  });
  it('says when the product is gone', () => {
    expect(wishlistErrorMessage(new ApiError(404, 'NOT_FOUND', 'Product not found'))).toBe(
      'This product is no longer available.',
    );
  });
  it('tells the customer when the server cannot be reached', () => {
    expect(wishlistErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'x'))).toMatch(/could not reach/);
  });
  it('shows the message of any other API error', () => {
    expect(wishlistErrorMessage(new ApiError(403, 'FORBIDDEN', 'Account suspended'))).toBe('Account suspended');
  });
});
