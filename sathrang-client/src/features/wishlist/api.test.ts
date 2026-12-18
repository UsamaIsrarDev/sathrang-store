import { afterEach, describe, expect, it, vi } from 'vitest';
import { addToWishlist, fetchProductVariants, fetchWishlist, removeFromWishlist } from './api';

afterEach(() => vi.unstubAllGlobals());

function lastCall(mock: ReturnType<typeof vi.fn>) {
  return mock.mock.calls[0] as unknown as [string, RequestInit];
}

describe('wishlist requests', () => {
  it('reads the saved products from the data of the answer', async () => {
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: [{ id: 'p1' }] }), { status: 200 }));
    vi.stubGlobal('fetch', mock);

    await expect(fetchWishlist()).resolves.toEqual([{ id: 'p1' }]);
    expect(lastCall(mock)[0]).toBe('/api/v1/wishlist');
  });

  it('saves a product with a PUT and accepts the empty answer', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(addToWishlist('p1')).resolves.toBeUndefined();
    const [url, init] = lastCall(mock);
    expect(url).toBe('/api/v1/wishlist/p1');
    expect(init.method).toBe('PUT');
  });

  it('removes a product with a DELETE and accepts the empty answer', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(removeFromWishlist('p1')).resolves.toBeUndefined();
    const [url, init] = lastCall(mock);
    expect(url).toBe('/api/v1/wishlist/p1');
    expect(init.method).toBe('DELETE');
  });

  it('reads the variants of a product by its slug', async () => {
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: { variants: [] } }), { status: 200 }));
    vi.stubGlobal('fetch', mock);

    await fetchProductVariants('white-sage');
    expect(lastCall(mock)[0]).toBe('/api/v1/products/white-sage');
  });
});
