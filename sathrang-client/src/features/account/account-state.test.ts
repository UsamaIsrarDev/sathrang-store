import { describe, expect, it } from 'vitest';
import { safeNext } from '@/features/auth/safe-next';
import {
  ACCOUNT_LINKS,
  guardRedirect,
  isActiveLink,
  latestOrders,
  loginPath,
  OVERVIEW_ORDERS,
  overviewAddresses,
} from './account-state';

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
  it('lists the wishlist page', () => {
    expect(ACCOUNT_LINKS.map((link) => link.href)).toContain('/account/wishlist');
  });
  it('lists the profile page', () => {
    expect(ACCOUNT_LINKS.map((link) => link.href)).toContain('/account/profile');
  });
  it('only lists addresses inside the account', () => {
    expect(ACCOUNT_LINKS.every((link) => link.href.startsWith('/account'))).toBe(true);
  });
});

describe('guardRedirect', () => {
  it('sends a visitor to the login page with the page to come back to', () => {
    expect(guardRedirect('/account/orders', false)).toBe('/login?next=%2Faccount%2Forders');
  });
  it('sends a customer who just logged out to the home page', () => {
    expect(guardRedirect('/account', true)).toBe('/');
  });
});

describe('latestOrders', () => {
  it('keeps the first three, which are the newest', () => {
    const orders = [5, 4, 3, 2, 1];
    expect(OVERVIEW_ORDERS).toBe(3);
    expect(latestOrders(orders)).toEqual([5, 4, 3]);
  });
  it('shows fewer when there are fewer, and none when there are none', () => {
    expect(latestOrders([1])).toEqual([1]);
    expect(latestOrders([])).toEqual([]);
  });
});

describe('overviewAddresses', () => {
  const home = { id: 'a', isDefaultShipping: true, isDefaultBilling: true };
  const office = { id: 'b', isDefaultShipping: false, isDefaultBilling: false };
  const billing = { id: 'c', isDefaultShipping: false, isDefaultBilling: true };

  it('shows one address once when it is both defaults', () => {
    expect(overviewAddresses([office, home])).toEqual([{ address: home, shipping: true, billing: true }]);
  });
  it('shows two addresses when shipping and billing differ, shipping first', () => {
    const shipping = { id: 'd', isDefaultShipping: true, isDefaultBilling: false };
    expect(overviewAddresses([billing, shipping])).toEqual([
      { address: shipping, shipping: true, billing: false },
      { address: billing, shipping: false, billing: true },
    ]);
  });
  it('shows nothing when no address is a default', () => {
    expect(overviewAddresses([office])).toEqual([]);
    expect(overviewAddresses([])).toEqual([]);
  });
});
