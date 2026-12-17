import { describe, expect, it } from 'vitest';
import { priceLabels } from './product-price';

describe('priceLabels', () => {
  it('shows the price only for a normal product', () => {
    expect(priceLabels({ priceFromCents: 590, compareAtFromCents: null, currency: 'EUR' })).toEqual({
      price: '€5.90',
      was: null,
    });
  });

  it('shows the old price when the product is on sale', () => {
    expect(priceLabels({ priceFromCents: 590, compareAtFromCents: 790, currency: 'EUR' })).toEqual({
      price: '€5.90',
      was: '€7.90',
    });
  });

  it('ignores an old price that is not higher', () => {
    for (const compareAtFromCents of [590, 100]) {
      expect(priceLabels({ priceFromCents: 590, compareAtFromCents, currency: 'EUR' }).was).toBeNull();
    }
  });
});
