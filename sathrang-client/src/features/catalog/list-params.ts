import { z } from 'zod';

export const SORT_OPTIONS = [
  { value: '-createdAt', label: 'Newest' },
  { value: 'price', label: 'Price: low to high' },
  { value: '-price', label: 'Price: high to low' },
  { value: 'title', label: 'Name A to Z' },
] as const;

export const PAGE_SIZE = 20;
const DEFAULT_SORT = SORT_OPTIONS[0].value;

const schema = z.object({
  // A bad value (page=abc, page=0, an unknown sort) falls back instead of failing the page.
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  sort: z.enum(SORT_OPTIONS.map((option) => option.value)).catch(DEFAULT_SORT),
});

export type ListParams = z.infer<typeof schema>;
export type RawSearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/** Reads the query string of a listing page. The URL is untrusted input. */
export function parseListParams(raw: RawSearchParams): ListParams {
  return schema.parse({ page: first(raw.page), sort: first(raw.sort) });
}

/** The query for `GET /products`, with the fixed part of the page (category, brand). */
export function productsQuery(fixed: Record<string, string>, params: ListParams) {
  return { ...fixed, sort: params.sort, page: String(params.page), limit: String(PAGE_SIZE) };
}

/**
 * The URL of a listing page. Defaults are left out so the address stays short.
 * `fixed` is the part that belongs to the page itself, such as the search text `q`.
 */
export function listHref(
  basePath: string,
  params: ListParams,
  fixed: Record<string, string> = {},
): string {
  const query = new URLSearchParams(fixed);
  if (params.sort !== DEFAULT_SORT) query.set('sort', params.sort);
  if (params.page > 1) query.set('page', String(params.page));
  const text = query.toString();
  return text ? `${basePath}?${text}` : basePath;
}

/** Page numbers to show: the first, the last and two on each side of the current one. */
export function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const wanted = new Set([1, totalPages]);
  for (let n = page - 2; n <= page + 2; n++) if (n >= 1 && n <= totalPages) wanted.add(n);
  const sorted = [...wanted].sort((a, b) => a - b);
  const result: (number | 'gap')[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) result.push('gap');
    result.push(n);
  });
  return result;
}
