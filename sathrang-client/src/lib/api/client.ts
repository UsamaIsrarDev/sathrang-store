import { ApiError } from './api-error';
import { expireSession, getAccessToken, setAccessToken } from './session';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

export type RequestOptions = Omit<RequestInit, 'body' | 'headers'> & {
  body?: unknown;
  headers?: Record<string, string>;
  cartToken?: string;
};

async function send(path: string, options: RequestOptions): Promise<Response> {
  const { body, headers, cartToken, ...init } = options;
  const token = getAccessToken();
  const isForm = body instanceof FormData;

  try {
    return await fetch(`${BASE_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        // The browser sets the multipart boundary for uploads itself.
        ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(cartToken && { 'X-Cart-Token': cartToken }),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server');
  }
}

async function requestNewToken(): Promise<void> {
  const response = await send('/auth/refresh', { method: 'POST' });
  if (!response.ok) throw await ApiError.from(response);
  const { data } = (await response.json()) as { data: { accessToken: string } };
  setAccessToken(data.accessToken);
}

let refreshing: Promise<void> | null = null;

/**
 * One refresh at a time. A rotated token that is used twice revokes the whole
 * session, so the Web Lock also makes other tabs wait their turn.
 */
export function refreshSession(): Promise<void> {
  refreshing ??= (async () => {
    const locks = globalThis.navigator?.locks;
    if (locks) await locks.request('sathrang-refresh', requestNewToken);
    else await requestNewToken();
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function request(path: string, options: RequestOptions): Promise<Response> {
  const usedToken = getAccessToken();
  let response = await send(path, options);

  if (response.status === 401 && usedToken) {
    // Another request may already have refreshed while this one was on its way.
    if (getAccessToken() === usedToken) {
      try {
        await refreshSession();
      } catch (error) {
        // A network or server problem does not mean the user is logged out.
        if (error instanceof ApiError && error.statusCode === 401) expireSession();
        throw error;
      }
    }
    response = await send(path, options);
  }

  if (!response.ok) throw await ApiError.from(response);
  return response;
}

/** For one resource: returns what is inside `{ data }`. A 204 gives undefined. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await request(path, options);
  if (response.status === 204) return undefined as T;
  return ((await response.json()) as { data: T }).data;
}

/** For lists: keeps `meta` (pagination) next to `data`. */
export async function apiList<T, M = Record<string, number>>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T[]; meta: M }> {
  return (await request(path, options)).json() as Promise<{ data: T[]; meta: M }>;
}
