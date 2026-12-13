export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Return this from a controller to get `{ data, meta }` instead of `{ data }`.
 * The response interceptor recognises the class.
 */
export class Paginated<T> {
  readonly meta: PageMeta;

  constructor(
    readonly data: T[],
    { page, limit, total }: Omit<PageMeta, 'totalPages'>,
  ) {
    this.meta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  }
}
