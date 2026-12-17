import { ApiError } from './api-error';

// The Next.js server reaches the API directly. The browser uses /api/v1 on this site.
const API_URL = `${process.env.API_ORIGIN ?? 'http://localhost:4000'}/api/v1`;

type ServerOptions = {
  query?: Record<string, string>;
  /** Seconds the answer may be reused (see docs/FRONTEND.md, section 2). */
  revalidate: number;
};

async function get(path: string, { query, revalidate }: ServerOptions): Promise<Response> {
  const search = query ? `?${new URLSearchParams(query)}` : '';
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${search}`, { next: { revalidate } });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server');
  }
  if (!response.ok) throw await ApiError.from(response);
  return response;
}

/** One resource, for Server Components. No cookies and no token: public data only. */
export async function serverApi<T>(path: string, options: ServerOptions): Promise<T> {
  return ((await (await get(path, options)).json()) as { data: T }).data;
}

/** A list with its pagination, for Server Components. */
export async function serverApiList<T, M>(
  path: string,
  options: ServerOptions,
): Promise<{ data: T[]; meta: M }> {
  return (await get(path, options)).json() as Promise<{ data: T[]; meta: M }>;
}
