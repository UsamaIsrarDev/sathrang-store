import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveCartToken } from '@/features/cart/cart-token';
import { placeOrder } from './api';
import type { PlacedOrder } from './types';

const placed: PlacedOrder = {
  order: {
    number: 1042,
    status: 'PENDING_PAYMENT',
    currency: 'EUR',
    email: 'guest@example.com',
    placedAt: '2026-12-19T10:00:00.000Z',
    subtotalCents: 5000,
    discountCents: 0,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 5000,
  },
  payment: { provider: 'STRIPE', status: 'PENDING', clientSecret: 'pi_1_secret_2' },
};

let jar: Map<string, string>;
beforeEach(() => {
  jar = new Map();
  vi.stubGlobal('document', {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(line: string) {
      const [pair] = line.split('; ');
      const [name, ...value] = pair.split('=');
      jar.set(name, value.join('='));
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('placeOrder', () => {
  it('posts the order with the guest cart token and returns what the API answers', async () => {
    saveCartToken('guest-token');
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: placed }), { status: 201 }));
    vi.stubGlobal('fetch', mock);

    const result = await placeOrder({ paymentProvider: 'STRIPE', shippingAddressId: 'a-1' });

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/checkout');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Cart-Token']).toBe('guest-token');
    expect(JSON.parse(init.body as string)).toEqual({
      paymentProvider: 'STRIPE',
      shippingAddressId: 'a-1',
    });
    expect(result.payment.clientSecret).toBe('pi_1_secret_2');
  });

  it('throws the API error, so the page can explain it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'EMPTY_CART', message: 'The cart is empty' }), {
            status: 400,
          }),
      ),
    );
    await expect(placeOrder({ paymentProvider: 'STRIPE' })).rejects.toMatchObject({
      statusCode: 400,
      error: 'EMPTY_CART',
    });
  });
});
