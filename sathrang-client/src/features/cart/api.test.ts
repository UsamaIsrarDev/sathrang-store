import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addCartItem, fetchCart, mergeGuestCart, removeCartItem, updateCartItem } from './api';
import { getCartToken, saveCartToken } from './cart-token';
import type { Cart } from './types';

const BASE = '/api/v1';
const cart = (patch: Partial<Cart> = {}): Cart => ({
  items: [],
  itemCount: 0,
  subtotalCents: 0,
  currency: 'EUR',
  guestToken: null,
  ...patch,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let jar: Map<string, string>;
beforeEach(() => {
  jar = new Map();
  vi.stubGlobal('document', {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(line: string) {
      const [pair, ...attrs] = line.split('; ');
      const [name, ...value] = pair.split('=');
      if (attrs.includes('Max-Age=0')) jar.delete(name);
      else jar.set(name, value.join('='));
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const mock = vi.fn(async () => response);
  vi.stubGlobal('fetch', mock);
  const call = () => {
    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    return { url, init, headers: init.headers as Record<string, string> };
  };
  return call;
}

describe('cart requests', () => {
  it('sends the guest token with a read', async () => {
    saveCartToken('g_abc');
    const call = stubFetch(json(200, { data: cart() }));
    await fetchCart();
    expect(call().url).toBe(`${BASE}/cart`);
    expect(call().headers['X-Cart-Token']).toBe('g_abc');
  });

  it('sends no token header when the visitor has none', async () => {
    const call = stubFetch(json(200, { data: cart() }));
    await fetchCart();
    expect(call().headers).not.toHaveProperty('X-Cart-Token');
  });

  it('adds an item and keeps the token the API made', async () => {
    const call = stubFetch(json(200, { data: cart({ guestToken: 'g_new', itemCount: 2 }) }));
    const result = await addCartItem('v1', 2);
    expect(call().url).toBe(`${BASE}/cart/items`);
    expect(call().init.method).toBe('POST');
    expect(JSON.parse(call().init.body as string)).toEqual({ variantId: 'v1', quantity: 2 });
    expect(result.itemCount).toBe(2);
    expect(getCartToken()).toBe('g_new');
  });

  it('replaces a stale token when the API starts a new cart', async () => {
    saveCartToken('g_old');
    stubFetch(json(200, { data: cart({ guestToken: 'g_new' }) }));
    await addCartItem('v1', 1);
    expect(getCartToken()).toBe('g_new');
  });

  it('keeps no token for a customer cart, which has none', async () => {
    stubFetch(json(200, { data: cart({ guestToken: null }) }));
    await addCartItem('v1', 1);
    expect(getCartToken()).toBeUndefined();
  });

  it('sets a quantity and removes a line, with the id written safely', async () => {
    const patch = stubFetch(json(200, { data: cart() }));
    await updateCartItem('a/b', 3);
    expect(patch().url).toBe(`${BASE}/cart/items/a%2Fb`);
    expect(patch().init.method).toBe('PATCH');
    expect(JSON.parse(patch().init.body as string)).toEqual({ quantity: 3 });

    const del = stubFetch(json(200, { data: cart() }));
    await removeCartItem('x1');
    expect(del().url).toBe(`${BASE}/cart/items/x1`);
    expect(del().init.method).toBe('DELETE');
  });

  it('shows a stock error as an ApiError with the stock details', async () => {
    stubFetch(
      json(409, {
        error: 'OUT_OF_STOCK',
        message: 'Not enough stock',
        details: [{ variantId: 'v1', available: 2 }],
      }),
    );
    await expect(addCartItem('v1', 5)).rejects.toMatchObject({
      statusCode: 409,
      error: 'OUT_OF_STOCK',
    });
  });
});

describe('mergeGuestCart', () => {
  it('does nothing without a guest token', async () => {
    const mock = vi.fn();
    vi.stubGlobal('fetch', mock);
    await expect(mergeGuestCart()).resolves.toBeNull();
    expect(mock).not.toHaveBeenCalled();
  });

  it('merges, then forgets the token', async () => {
    saveCartToken('g_abc');
    const call = stubFetch(json(200, { data: { ...cart(), adjustments: [] } }));
    await mergeGuestCart();
    expect(call().url).toBe(`${BASE}/cart/merge`);
    expect(call().init.method).toBe('POST');
    expect(call().headers['X-Cart-Token']).toBe('g_abc');
    expect(getCartToken()).toBeUndefined();
  });

  it('keeps the token when the merge fails, so it can be tried again', async () => {
    saveCartToken('g_abc');
    stubFetch(json(503, { error: 'UNAVAILABLE', message: 'x' }));
    await expect(mergeGuestCart()).rejects.toMatchObject({ statusCode: 503 });
    expect(getCartToken()).toBe('g_abc');
  });
});
