import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOrder, trackOrder } from './api';

const order = {
  number: 1042,
  status: 'PAID',
  currency: 'EUR',
  totalCents: 5000,
  itemCount: 1,
  items: [{ productTitle: 'Linen shirt', variantTitle: 'M', quantity: 1 }],
};

function stubFetch() {
  const mock = vi.fn(async () => new Response(JSON.stringify({ data: order }), { status: 200 }));
  vi.stubGlobal('fetch', mock);
  return () => (mock.mock.calls[0] as unknown as [string, RequestInit])[0];
}
afterEach(() => vi.unstubAllGlobals());

describe('order requests', () => {
  it('reads a customer order by number', async () => {
    const url = stubFetch();
    expect((await fetchOrder(1042)).status).toBe('PAID');
    expect(url()).toBe('/api/v1/orders/1042');
  });

  it('looks a guest order up by number and an encoded email', async () => {
    const url = stubFetch();
    await trackOrder(1042, 'a+b@example.com');
    expect(url()).toBe('/api/v1/track-order?number=1042&email=a%2Bb%40example.com');
  });
});
