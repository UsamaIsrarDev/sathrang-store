import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { forgotPassword, resetPassword } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('password reset requests', () => {
  it('asks for a link and accepts the empty answer', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(forgotPassword({ email: 'anna@example.com' })).resolves.toBeUndefined();

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/auth/forgot-password');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ email: 'anna@example.com' });
  });

  it('sets the new password with the token from the email', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', mock);

    await expect(resetPassword({ token: 'abc', newPassword: 'a-new-password' })).resolves.toBeUndefined();

    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/auth/reset-password');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ token: 'abc', newPassword: 'a-new-password' });
  });

  it('rejects a token that cannot be used with the code the page looks for', async () => {
    const body = { statusCode: 400, error: 'INVALID_RESET_TOKEN', message: 'Invalid or expired reset token' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 400 })));

    const failure = await resetPassword({ token: 'old', newPassword: 'a-new-password' }).catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).statusCode).toBe(400);
    expect((failure as ApiError).error).toBe('INVALID_RESET_TOKEN');
  });
});
