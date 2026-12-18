import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import {
  canCheckout,
  cartErrorMessage,
  cartLinkLabel,
  clampQuantity,
  lineProblem,
  maxQuantity,
  mergeNoticeLines,
} from './cart-state';
import type { CartLine } from './types';

const line = (patch: Partial<CartLine> = {}): CartLine => ({
  id: 'l1',
  variantId: 'v1',
  productId: 'p1',
  productSlug: 'sage',
  productTitle: 'Sage',
  variantTitle: '50 g',
  image: null,
  unitPriceCents: 500,
  quantity: 2,
  lineTotalCents: 1000,
  available: true,
  availableQuantity: 10,
  ...patch,
});

describe('maxQuantity', () => {
  it('treats 10 as "10 or more", because the API never shows more', () => {
    expect(maxQuantity(10)).toBe(99);
  });
  it('uses the exact stock below that', () => {
    expect(maxQuantity(3)).toBe(3);
    expect(maxQuantity(0)).toBe(0);
    expect(maxQuantity(-1)).toBe(0);
  });
});

describe('clampQuantity', () => {
  it('keeps the value between 1 and the maximum', () => {
    expect(clampQuantity(0, 5)).toBe(1);
    expect(clampQuantity(9, 5)).toBe(5);
    expect(clampQuantity(3, 5)).toBe(3);
  });
  it('turns a broken number into 1 and cuts decimals', () => {
    expect(clampQuantity(Number.NaN, 5)).toBe(1);
    expect(clampQuantity(2.9, 5)).toBe(2);
  });
});

describe('lineProblem', () => {
  it('says nothing about a line that can be bought', () => {
    expect(lineProblem(line())).toBeNull();
  });
  it('asks to remove a line with no stock', () => {
    expect(lineProblem(line({ available: false, availableQuantity: 0 }))).toMatch(/Remove it/);
  });
  it('asks to lower the quantity when some stock is left', () => {
    expect(lineProblem(line({ available: false, availableQuantity: 1 }))).toBe(
      'Only 1 available. Lower the quantity to continue.',
    );
  });
});

describe('canCheckout', () => {
  it('needs at least one line', () => {
    expect(canCheckout({ items: [] })).toBe(false);
  });
  it('is blocked by one line that cannot be bought', () => {
    expect(canCheckout({ items: [line(), line({ id: 'l2', available: false })] })).toBe(false);
  });
  it('is open when every line can be bought', () => {
    expect(canCheckout({ items: [line(), line({ id: 'l2' })] })).toBe(true);
  });
});

describe('cartLinkLabel', () => {
  it('names the count for screen readers', () => {
    expect(cartLinkLabel(0)).toBe('Cart');
    expect(cartLinkLabel(1)).toBe('Cart, 1 item');
    expect(cartLinkLabel(3)).toBe('Cart, 3 items');
  });
});

describe('cartErrorMessage', () => {
  const stock = (available: number) =>
    new ApiError(409, 'OUT_OF_STOCK', 'Not enough stock', [
      { variantId: 'v1', available } as unknown as { field: string; message: string },
    ]);

  it('tells how many are left', () => {
    expect(cartErrorMessage(stock(3))).toBe('Only 3 available.');
  });
  it('says out of stock when none are left', () => {
    expect(cartErrorMessage(stock(0))).toBe('Sorry, this item is out of stock.');
  });
  it('uses the API message for other errors', () => {
    expect(cartErrorMessage(new ApiError(422, 'VALIDATION_ERROR', 'Too many'))).toBe('Too many');
  });
  it('does not show the text of an unknown error', () => {
    expect(cartErrorMessage(new Error('secret detail'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('mergeNoticeLines', () => {
  const items = [
    { variantId: 'v1', productTitle: 'White Sage Bundle', variantTitle: '50 g' },
  ] as unknown as CartLine[];

  it('says how many of a line were added when it was added in part', () => {
    expect(mergeNoticeLines({ items, adjustments: [{ variantId: 'v1', requested: 5, added: 2 }] })).toEqual([
      'White Sage Bundle (50 g): 2 of 5 added.',
    ]);
  });
  it('says that a line could not be added at all', () => {
    expect(mergeNoticeLines({ items, adjustments: [{ variantId: 'v1', requested: 3, added: 0 }] })).toEqual([
      'White Sage Bundle (50 g): 3 could not be added.',
    ]);
  });
  it('does not know the name of a line that is not in the cart, and still says so', () => {
    expect(mergeNoticeLines({ items: [], adjustments: [{ variantId: 'gone', requested: 1, added: 0 }] })).toEqual([
      'An item: 1 could not be added.',
    ]);
  });
  it('has no lines when nothing was adjusted', () => {
    expect(mergeNoticeLines({ items, adjustments: [] })).toEqual([]);
  });
});
