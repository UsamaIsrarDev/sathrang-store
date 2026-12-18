import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteAddress, updateAddress } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('address requests', () => {
  it('changes an address with a PATCH that holds only what changes', async () => {
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: { id: 'a1' } }), { status: 200 }));
    vi.stubGlobal('fetch', mock);

    await updateAddress('a1', { isDefaultShipping: true, label: null });

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/me/addresses/a1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ isDefaultShipping: true, label: null });
  });

  it('deletes an address and accepts the empty answer', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(deleteAddress('a1')).resolves.toBeUndefined();

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/me/addresses/a1');
    expect(init.method).toBe('DELETE');
  });
});
