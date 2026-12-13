import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import type {
  Brand,
  Category,
  ProductVariant,
} from '../../../generated/prisma/client';
import {
  assertPricing,
  assertPublishable,
  escapeLike,
  isVariantOptions,
  leavesNoActiveVariant,
  toAdminListItem,
  type AdminProduct,
} from './admin-product-rules';

describe('assertPricing', () => {
  it('accepts no original price, or a higher one', () => {
    expect(() => assertPricing(500, undefined, 'x')).not.toThrow();
    expect(() => assertPricing(500, null, 'x')).not.toThrow();
    expect(() => assertPricing(500, 501, 'x')).not.toThrow();
  });

  it('refuses an original price that is not higher, on the given field', () => {
    for (const compareAt of [0, 499, 500]) {
      expect(() =>
        assertPricing(500, compareAt, 'variant.compareAtCents'),
      ).toThrow(FieldValidationException);
    }
  });
});

describe('escapeLike', () => {
  it('puts a backslash before %, _ and \\ only', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('a\\b')).toBe('a\\\\b');
    expect(escapeLike('plain text-1')).toBe('plain text-1');
  });
});

describe('assertPublishable', () => {
  it('only checks products that are being published', () => {
    expect(() => assertPublishable(undefined, [])).not.toThrow();
    expect(() => assertPublishable('DRAFT', [])).not.toThrow();
    expect(() => assertPublishable('ARCHIVED', [])).not.toThrow();
  });

  it('needs an active variant to publish', () => {
    expect(() => assertPublishable('PUBLISHED', [])).toThrow(
      FieldValidationException,
    );
    expect(() => assertPublishable('PUBLISHED', [{ isActive: false }])).toThrow(
      FieldValidationException,
    );
    expect(() =>
      assertPublishable('PUBLISHED', [{ isActive: false }, { isActive: true }]),
    ).not.toThrow();
  });
});

describe('leavesNoActiveVariant', () => {
  it('only protects published products', () => {
    expect(leavesNoActiveVariant('DRAFT', 0)).toBe(false);
    expect(leavesNoActiveVariant('ARCHIVED', 0)).toBe(false);
  });

  it('is true for a published product with no other active variant', () => {
    expect(leavesNoActiveVariant('PUBLISHED', 0)).toBe(true);
    expect(leavesNoActiveVariant('PUBLISHED', 1)).toBe(false);
    expect(leavesNoActiveVariant('PUBLISHED', 3)).toBe(false);
  });
});

describe('isVariantOptions', () => {
  it('accepts a few short text values', () => {
    expect(isVariantOptions({ size: '50g' })).toBe(true);
    expect(isVariantOptions({ size: '50g', scent: 'Rose' })).toBe(true);
  });

  it.each([
    ['null', null],
    ['an array', ['50g']],
    ['text', 'size'],
    ['an empty object', {}],
    ['a number value', { size: 50 }],
    ['an empty value', { size: '' }],
    ['a nested object', { size: { a: 'b' } }],
    ['a long value', { size: 'x'.repeat(51) }],
    ['a long key', { ['k'.repeat(31)]: 'x' }],
    [
      'too many entries',
      Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, 'v'])),
    ],
  ])('refuses %s', (_name, value) => {
    expect(isVariantOptions(value)).toBe(false);
  });
});

function variant(partial: Partial<ProductVariant>): ProductVariant {
  return {
    id: 'v',
    productId: 'p',
    sku: 'SKU',
    title: 'Default',
    options: null,
    priceCents: 1000,
    compareAtCents: null,
    currency: 'EUR',
    weightGrams: 0,
    stock: 10,
    lowStockAt: 5,
    isActive: true,
    position: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...partial,
  };
}

function product(variants: ProductVariant[]): AdminProduct {
  return {
    id: 'p',
    title: 'Sage',
    slug: 'sage',
    description: null,
    origin: null,
    status: 'DRAFT',
    isFeatured: false,
    isNew: false,
    brandId: null,
    categoryId: 'c',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    brand: null,
    category: { id: 'c', name: 'Incense' } as Category,
    variants,
    images: [],
  };
}

describe('toAdminListItem', () => {
  it('sums stock of every variant and takes the cheapest active price', () => {
    const item = toAdminListItem(
      product([
        variant({ stock: 3, priceCents: 900 }),
        variant({ stock: 20, priceCents: 400, isActive: false }),
        variant({ stock: 7, priceCents: 700 }),
      ]),
    );
    expect(item.variantCount).toBe(3);
    expect(item.totalStock).toBe(30);
    expect(item.priceFromCents).toBe(700);
  });

  it('has no price when no variant is active', () => {
    const item = toAdminListItem(product([variant({ isActive: false })]));
    expect(item.priceFromCents).toBeNull();
  });

  it('flags low stock only for active variants, at or below their level', () => {
    const low = (stock: number, isActive = true) =>
      toAdminListItem(product([variant({ stock, lowStockAt: 5, isActive })]))
        .lowStock;
    expect(low(6)).toBe(false);
    expect(low(5)).toBe(true);
    expect(low(0)).toBe(true);
    expect(low(0, false)).toBe(false);
  });

  it('keeps brand and image as small objects', () => {
    const withBrand = product([variant({})]);
    withBrand.brand = { id: 'b', name: 'Stone' } as Brand;
    withBrand.images = [
      { url: 'https://x/y.jpg', alt: 'y' } as AdminProduct['images'][number],
    ];
    const item = toAdminListItem(withBrand);
    expect(item.brand).toEqual({ id: 'b', name: 'Stone' });
    expect(item.image).toEqual({ url: 'https://x/y.jpg', alt: 'y' });
  });
});
