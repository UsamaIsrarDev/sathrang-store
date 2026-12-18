/** The places of the customer account that exist. A link is added here when its page is built. */
export const ACCOUNT_LINKS = [
  { href: '/account', label: 'Overview' },
  { href: '/account/orders', label: 'Orders' },
  { href: '/account/addresses', label: 'Addresses' },
  { href: '/account/wishlist', label: 'Wishlist' },
  { href: '/account/profile', label: 'Profile' },
] as const;

/** Where a visitor goes to log in and then comes back to the page they asked for. */
export function loginPath(pathname: string): string {
  return `/login?next=${encodeURIComponent(pathname)}`;
}

/**
 * Where a guarded page sends someone who has no user. A customer who just chose Log out
 * goes to the home page: there is nothing to come back to. A visitor, or a customer whose
 * session ran out, goes to the login page and comes back to this page afterwards.
 */
export function guardRedirect(pathname: string, justLoggedOut: boolean): string {
  return justLoggedOut ? '/' : loginPath(pathname);
}

/** How many of the latest orders the overview shows. */
export const OVERVIEW_ORDERS = 3;

/** The newest orders for the overview. The API lists newest first, so these are the first ones. */
export function latestOrders<T>(orders: readonly T[]): T[] {
  return orders.slice(0, OVERVIEW_ORDERS);
}

/**
 * The default addresses for the overview. Shipping and billing are usually the same address,
 * and then it is shown once, with both words.
 */
export function overviewAddresses<T extends { id: string; isDefaultShipping: boolean; isDefaultBilling: boolean }>(
  addresses: readonly T[],
): { address: T; shipping: boolean; billing: boolean }[] {
  const shipping = addresses.find((address) => address.isDefaultShipping);
  const billing = addresses.find((address) => address.isDefaultBilling);
  if (shipping && billing && shipping.id === billing.id) {
    return [{ address: shipping, shipping: true, billing: true }];
  }
  return [
    ...(shipping ? [{ address: shipping, shipping: true, billing: false }] : []),
    ...(billing ? [{ address: billing, shipping: false, billing: true }] : []),
  ];
}

/**
 * Is this link the page being shown, or a page below it? `/account` must not stay marked
 * on `/account/orders`, so the overview is only active on its own address.
 */
export function isActiveLink(pathname: string, href: string): boolean {
  if (href === '/account') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
