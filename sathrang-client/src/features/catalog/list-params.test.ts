import { describe, expect, it } from 'vitest';
import { listHref, pageWindow, parseListParams, productsQuery } from './list-params';

describe('parseListParams', () => {
  it('uses page 1 and the newest first when nothing is given', () => {
    expect(parseListParams({})).toEqual({ page: 1, sort: '-createdAt' });
  });

  it('reads a page and a sort', () => {
    expect(parseListParams({ page: '3', sort: 'price' })).toEqual({ page: 3, sort: 'price' });
  });

  it('falls back instead of failing on bad input', () => {
    for (const page of ['abc', '0', '-2', '1.5', '999999', '']) {
      expect(parseListParams({ page }).page).toBe(1);
    }
    expect(parseListParams({ sort: 'password' }).sort).toBe('-createdAt');
    // -popularity is planned in the API but not built, so it is not offered yet.
    expect(parseListParams({ sort: '-popularity' }).sort).toBe('-createdAt');
  });

  it('takes the first value when a parameter is repeated', () => {
    expect(parseListParams({ page: ['2', '5'], sort: ['title', 'price'] })).toEqual({
      page: 2,
      sort: 'title',
    });
  });
});

describe('productsQuery', () => {
  it('adds the fixed part, the sort, the page and the page size', () => {
    expect(productsQuery({ category: 'sage' }, { page: 2, sort: 'price' })).toEqual({
      category: 'sage',
      sort: 'price',
      page: '2',
      limit: '20',
    });
  });
});

describe('listHref', () => {
  it('leaves out what is the default', () => {
    expect(listHref('/category/sage', { page: 1, sort: '-createdAt' })).toBe('/category/sage');
  });

  it('keeps the sort and the page', () => {
    expect(listHref('/category/sage', { page: 3, sort: 'title' })).toBe(
      '/category/sage?sort=title&page=3',
    );
  });

  it('does not write page 1', () => {
    expect(listHref('/category/sage', { page: 1, sort: '-price' })).toBe('/category/sage?sort=-price');
  });
});

describe('pageWindow', () => {
  it('shows every page of a short list', () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows the first, the last and the pages around the current one', () => {
    expect(pageWindow(10, 20)).toEqual([1, 'gap', 8, 9, 10, 11, 12, 'gap', 20]);
  });

  it('has no gap next to the ends', () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, 'gap', 20]);
    expect(pageWindow(20, 20)).toEqual([1, 'gap', 18, 19, 20]);
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, 6, 'gap', 20]);
  });

  it('handles one page', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
  });
});

describe('listHref with a fixed part', () => {
  it('puts the fixed part first and keeps the sort and the page', () => {
    expect(listHref('/search', { page: 2, sort: 'title' }, { q: 'white sage' })).toBe(
      '/search?q=white+sage&sort=title&page=2',
    );
  });

  it('writes the fixed part alone when everything else is the default', () => {
    expect(listHref('/search', { page: 1, sort: '-createdAt' }, { q: 'a&b=c' })).toBe(
      '/search?q=a%26b%3Dc',
    );
  });
});
