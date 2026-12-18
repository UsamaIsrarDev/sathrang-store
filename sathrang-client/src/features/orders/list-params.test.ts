import { describe, expect, it } from 'vitest';
import { ordersHref, ordersQuery, parseOrdersParams } from './list-params';

const parse = (query: string) => parseOrdersParams(new URLSearchParams(query));

describe('parseOrdersParams', () => {
  it('starts at page 1 with no filter', () => {
    expect(parse('')).toEqual({ page: 1, status: undefined });
  });
  it('reads a page and a status', () => {
    expect(parse('page=3&status=SHIPPED')).toEqual({ page: 3, status: 'SHIPPED' });
  });
  it('falls back for a value that cannot be right', () => {
    expect(parse('page=abc&status=NOPE')).toEqual({ page: 1, status: undefined });
    expect(parse('page=0')).toEqual({ page: 1, status: undefined });
    expect(parse('page=-2')).toEqual({ page: 1, status: undefined });
  });
});

describe('ordersQuery', () => {
  it('asks for the page and the size', () => {
    expect(ordersQuery({ page: 2 })).toBe('page=2&limit=10');
  });
  it('adds the status only when there is one', () => {
    expect(ordersQuery({ page: 1, status: 'PAID' })).toBe('page=1&limit=10&status=PAID');
  });
});

describe('ordersHref', () => {
  it('leaves the defaults out', () => {
    expect(ordersHref({ page: 1 })).toBe('/account/orders');
  });
  it('keeps the filter and the page', () => {
    expect(ordersHref({ page: 2, status: 'DELIVERED' })).toBe(
      '/account/orders?status=DELIVERED&page=2',
    );
  });
  it('is read back to the same params', () => {
    const params = { page: 4, status: 'CANCELLED' as const };
    const query = ordersHref(params).split('?')[1];
    expect(parse(query)).toEqual(params);
  });
});
