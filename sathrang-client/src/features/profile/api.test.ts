import { afterEach, describe, expect, it, vi } from 'vitest';
import { changePassword, updateProfile } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('profile requests', () => {
  it('changes the profile with a PATCH that holds only what changes', async () => {
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: { id: 'u1' } }), { status: 200 }));
    vi.stubGlobal('fetch', mock);

    await updateProfile({ firstName: 'Anne', phone: null });

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/me');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ firstName: 'Anne', phone: null });
  });

  it('changes the password and accepts the empty answer', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(changePassword({ currentPassword: 'old', newPassword: 'a-new-password' })).resolves.toBeUndefined();

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/auth/change-password');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ currentPassword: 'old', newPassword: 'a-new-password' });
  });
});
