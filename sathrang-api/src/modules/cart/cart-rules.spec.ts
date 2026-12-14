import {
  isPurchasable,
  lineLimit,
  MAX_LINE_QUANTITY,
  mergedQuantity,
  newGuestToken,
  parseGuestToken,
} from './cart-rules';

describe('guest token', () => {
  it('makes a long random token that passes its own check', () => {
    const token = newGuestToken();
    expect(token).toMatch(/^g_[A-Za-z0-9_-]{43}$/);
    expect(parseGuestToken(token)).toBe(token);
  });

  it('never repeats', () => {
    const tokens = new Set(Array.from({ length: 200 }, newGuestToken));
    expect(tokens.size).toBe(200);
  });

  it.each([
    undefined,
    '',
    'g_short',
    `x_${'a'.repeat(43)}`,
    `g_${'a'.repeat(44)}`,
    `g_${'a'.repeat(42)}!`,
    ['g_' + 'a'.repeat(43)],
    42,
  ])('rejects %p', (value) => {
    expect(parseGuestToken(value)).toBeUndefined();
  });
});

describe('isPurchasable', () => {
  it('needs an active variant in a published product', () => {
    expect(isPurchasable({ isActive: true, productStatus: 'PUBLISHED' })).toBe(
      true,
    );
    expect(isPurchasable({ isActive: false, productStatus: 'PUBLISHED' })).toBe(
      false,
    );
    expect(isPurchasable({ isActive: true, productStatus: 'DRAFT' })).toBe(
      false,
    );
    expect(isPurchasable({ isActive: true, productStatus: 'ARCHIVED' })).toBe(
      false,
    );
  });
});

describe('lineLimit', () => {
  it('is the stock, up to the line maximum', () => {
    expect(lineLimit(true, 7)).toBe(7);
    expect(lineLimit(true, 5000)).toBe(MAX_LINE_QUANTITY);
    expect(lineLimit(true, 0)).toBe(0);
  });

  it('is 0 for a variant that cannot be bought', () => {
    expect(lineLimit(false, 50)).toBe(0);
  });
});

describe('mergedQuantity', () => {
  it('adds the guest units', () => {
    expect(mergedQuantity(0, 3, 10)).toBe(3);
    expect(mergedQuantity(2, 3, 10)).toBe(5);
  });

  it('stops at the limit', () => {
    expect(mergedQuantity(4, 3, 5)).toBe(5);
    expect(mergedQuantity(0, 8, 5)).toBe(5);
  });

  it('adds nothing when the limit is 0', () => {
    expect(mergedQuantity(0, 3, 0)).toBe(0);
  });

  it('never takes units away from the customer', () => {
    // The stock dropped to 2 after the customer put 4 in the cart.
    expect(mergedQuantity(4, 3, 2)).toBe(4);
    expect(mergedQuantity(4, 3, 0)).toBe(4);
  });
});
