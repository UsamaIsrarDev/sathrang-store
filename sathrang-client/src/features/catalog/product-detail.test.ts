import { afterEach, describe, expect, it, vi } from 'vitest';
import { getProduct } from './api';
import { productJsonLd } from './product-json-ld';
import type { ProductDetail, ProductVariant } from './types';
import { selectVariant, stockLabel, variantHref } from './variants';

const variant = (sku: string, inStock: boolean): ProductVariant => ({
  id: sku,
  sku,
  title: sku,
  priceCents: 590,
  compareAtCents: null,
  currency: 'EUR',
  inStock,
  stock: inStock ? 10 : 0,
});

afterEach(() => vi.unstubAllGlobals());

describe('selectVariant', () => {
  const variants = [variant('A', false), variant('B', true), variant('C', true)];

  it('takes the one in the address, even when sold out', () => {
    expect(selectVariant(variants, 'A').sku).toBe('A');
  });

  it('falls back to the first in stock', () => {
    expect(selectVariant(variants).sku).toBe('B');
    expect(selectVariant(variants, 'nope').sku).toBe('B');
  });

  it('takes the first when all are sold out', () => {
    expect(selectVariant([variant('A', false), variant('B', false)]).sku).toBe('A');
  });
});

describe('stock and address', () => {
  it('names the stock state', () => {
    expect(stockLabel({ inStock: false, stock: 0 })).toBe('Out of stock');
    expect(stockLabel({ inStock: true, stock: 3 })).toBe('Only 3 left');
    expect(stockLabel({ inStock: true, stock: 10 })).toBe('In stock');
  });

  it('encodes the SKU', () => {
    expect(variantHref('sage', 'A&B')).toBe('/product/sage?variant=A%26B');
  });
});

describe('productJsonLd', () => {
  const product = {
    slug: 'sage',
    title: '</script><b>',
    description: null,
    brand: null,
    images: [],
    variants: [variant('A', false)],
    rating: { average: null, count: 0 },
  } as unknown as ProductDetail;

  it('cannot close the script tag and writes the price as a decimal', () => {
    const text = productJsonLd(product, 'https://shop.example');
    expect(text).not.toContain('<');
    const data = JSON.parse(text);
    expect(data.name).toBe('</script><b>');
    expect(data.offers[0]).toMatchObject({
      price: '5.90',
      availability: 'https://schema.org/OutOfStock',
      url: 'https://shop.example/product/sage',
    });
    expect(data.aggregateRating).toBeUndefined();
  });
});

describe('getProduct', () => {
  it('gives null for an unknown product', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    await expect(getProduct('nope')).resolves.toBeNull();
  });
});
