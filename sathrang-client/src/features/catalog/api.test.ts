import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { getBrand, getBrands, getCategory, getCategoryTree, getHomeProducts, getMenuCategories, getProducts } from './api';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe('getCategory', () => {
  it('returns the category', async () => {
    const fetchMock = vi.fn(async () => json(200, { data: { slug: 'sage', name: 'Sage' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getCategory('sage')).resolves.toMatchObject({ name: 'Sage' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe('http://localhost:4000/api/v1/categories/sage');
    expect(init.next).toEqual({ revalidate: 60 });
  });

  it('gives null for an unknown category, so the page can answer 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { error: 'NOT_FOUND', message: 'x' })));
    await expect(getCategory('nope')).resolves.toBeNull();
  });

  it('keeps a server error an error, so a broken API is not shown as "not found"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { error: 'INTERNAL', message: 'x' })));
    await expect(getCategory('sage')).rejects.toMatchObject({ statusCode: 500 });
  });

  it('writes a slug with special characters safely into the path', async () => {
    const fetchMock = vi.fn(async () => json(404, {}));
    vi.stubGlobal('fetch', fetchMock);
    await getCategory('../admin?x=1');
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'http://localhost:4000/api/v1/categories/..%2Fadmin%3Fx%3D1',
    );
  });
});

describe('getProducts', () => {
  it('sends the query and keeps the pagination', async () => {
    const meta = { page: 2, limit: 20, total: 41, totalPages: 3 };
    const fetchMock = vi.fn(async () => json(200, { data: [{ slug: 'a' }], meta }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await getProducts({ category: 'sage', page: '2' });
    expect(result.meta).toEqual(meta);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'http://localhost:4000/api/v1/products?category=sage&page=2',
    );
  });

  it('turns a network failure into an ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))));
    await expect(getProducts({})).rejects.toBeInstanceOf(ApiError);
  });
});

describe('getCategoryTree', () => {
  it('reads the whole tree and lets it be reused for five minutes', async () => {
    const tree = [{ slug: 'incense', name: 'Incense', children: [{ slug: 'sage', name: 'Sage', children: [] }] }];
    const fetchMock = vi.fn(async () => json(200, { data: tree }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getCategoryTree()).resolves.toEqual(tree);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe('http://localhost:4000/api/v1/categories');
    expect(init.next).toEqual({ revalidate: 300 });
  });
});

describe('getMenuCategories', () => {
  it('gives the tree', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { data: [{ slug: 'incense', children: [] }] })));
    await expect(getMenuCategories()).resolves.toHaveLength(1);
  });

  it('gives an empty menu when the API fails, so the header and footer still open', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { error: 'INTERNAL', message: 'x' })));
    await expect(getMenuCategories()).resolves.toEqual([]);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))));
    await expect(getMenuCategories()).resolves.toEqual([]);
  });
});

describe('getHomeProducts', () => {
  it.each([
    ['isFeatured', 'isFeatured=true&limit=8'],
    ['isNew', 'isNew=true&limit=8'],
  ] as const)('asks for the %s products, 8 of them', async (flag, query) => {
    const fetchMock = vi.fn(async () => json(200, { data: [{ slug: 'a' }], meta: {} }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getHomeProducts(flag)).resolves.toEqual([{ slug: 'a' }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe(`http://localhost:4000/api/v1/products?${query}`);
    expect(init.next).toEqual({ revalidate: 300 });
  });

  it('keeps a failing API an error, so the home page shows the error page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { error: 'INTERNAL', message: 'x' })));
    await expect(getHomeProducts('isNew')).rejects.toMatchObject({ statusCode: 500 });
  });
});

describe('getBrand', () => {
  it('returns the brand', async () => {
    const fetchMock = vi.fn(async () => json(200, { data: { slug: 'satya', name: 'Satya' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getBrand('satya')).resolves.toMatchObject({ name: 'Satya' });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'http://localhost:4000/api/v1/brands/satya',
    );
  });

  it('gives null for an unknown or inactive brand, so the page can answer 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { error: 'NOT_FOUND', message: 'x' })));
    await expect(getBrand('nope')).resolves.toBeNull();
  });

  it('keeps a server error an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { error: 'INTERNAL', message: 'x' })));
    await expect(getBrand('satya')).rejects.toMatchObject({ statusCode: 500 });
  });

  it('writes a slug with special characters safely into the path', async () => {
    const fetchMock = vi.fn(async () => json(404, {}));
    vi.stubGlobal('fetch', fetchMock);
    await getBrand('../admin?x=1');
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'http://localhost:4000/api/v1/brands/..%2Fadmin%3Fx%3D1',
    );
  });
});

describe('getBrands', () => {
  it('reads the list and lets it be reused for five minutes', async () => {
    const fetchMock = vi.fn(async () => json(200, { data: [{ slug: 'satya' }] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getBrands()).resolves.toEqual([{ slug: 'satya' }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe('http://localhost:4000/api/v1/brands');
    expect(init.next).toEqual({ revalidate: 300 });
  });
});
