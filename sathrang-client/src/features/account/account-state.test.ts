import { describe, expect, it } from 'vitest';
import { safeNext } from '@/features/auth/safe-next';
import { ACCOUNT_LINKS, isActiveLink, loginPath } from './account-state';

describe('loginPath', () => {
  it('keeps the page to come back to', () => {
    expect(loginPath('/account/orders')).toBe('/login?next=%2Faccount%2Forders');
  });
  it('is read back by the login form unchanged', () => {
    const next = new URL(loginPath('/account/orders/1042'), 'http://x').searchParams.get('next');
    expect(safeNext(next)).toBe('/account/orders/1042');
  });
});

describe('isActiveLink', () => {
  it('marks the overview only on its own address', () => {
    expect(isActiveLink('/account', '/account')).toBe(true);
    expect(isActiveLink('/account/orders', '/account')).toBe(false);
  });
  it('marks a section for its page and the pages below it', () => {
    expect(isActiveLink('/account/orders', '/account/orders')).toBe(true);
    expect(isActiveLink('/account/orders/1042', '/account/orders')).toBe(true);
  });
  it('does not mix up sections that start the same', () => {
    expect(isActiveLink('/account/orders-old', '/account/orders')).toBe(false);
  });
});

describe('ACCOUNT_LINKS', () => {
  it('lists the orders page', () => {
    expect(ACCOUNT_LINKS.map((link) => link.href)).toContain('/account/orders');
  });
  it('lists the addresses page', () => {
    expect(ACCOUNT_LINKS.map((link) => link.href)).toContain('/account/addresses');
  });
  it('only lists addresses inside the account', () => {
    expect(ACCOUNT_LINKS.every((link) => link.href.startsWith('/account'))).toBe(true);
  });
});
