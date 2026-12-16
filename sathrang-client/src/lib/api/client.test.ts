import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './client';
import { getAccessToken, setAccessToken, setSessionExpiredHandler } from './session';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** A fake API where only the token "new" is accepted. */
function fakeApi(refreshStatus: number) {
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) {
      return json(refreshStatus, { data: { accessToken: 'new' } });
    }
    const auth = (init.headers as Record<string, string>).Authorization;
    return auth === 'Bearer new' ? json(200, { data: 'ok' }) : json(401, {});
  });
  vi.stubGlobal('fetch', mock);
  return () => mock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh')).length;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
  setSessionExpiredHandler(null);
});

describe('api', () => {
  it('refreshes once for requests that fail together, then retries them', async () => {
    const refreshes = fakeApi(200);
    setAccessToken('old');
    await expect(Promise.all([api('/me'), api('/orders')])).resolves.toEqual(['ok', 'ok']);
    expect(refreshes()).toBe(1);
  });

  it('ends the session when the refresh is rejected', async () => {
    fakeApi(401);
    const expired = vi.fn();
    setSessionExpiredHandler(expired);
    setAccessToken('old');
    await expect(api('/me')).rejects.toMatchObject({ statusCode: 401 });
    expect(expired).toHaveBeenCalledOnce();
  });

  it('keeps the session when the refresh fails for another reason', async () => {
    fakeApi(503);
    setAccessToken('old');
    await expect(api('/me')).rejects.toMatchObject({ statusCode: 503 });
    expect(getAccessToken()).toBe('old');
  });

  it('does not refresh for a visitor without a token', async () => {
    const refreshes = fakeApi(200);
    await expect(api('/me')).rejects.toMatchObject({ statusCode: 401 });
    expect(refreshes()).toBe(0);
  });
});
