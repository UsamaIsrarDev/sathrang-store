/** The places of the customer account that exist. A link is added here when its page is built. */
export const ACCOUNT_LINKS = [
  { href: '/account', label: 'Overview' },
  { href: '/account/orders', label: 'Orders' },
  { href: '/account/addresses', label: 'Addresses' },
] as const;

/** Where a visitor goes to log in and then comes back to the page they asked for. */
export function loginPath(pathname: string): string {
  return `/login?next=${encodeURIComponent(pathname)}`;
}

/**
 * Is this link the page being shown, or a page below it? `/account` must not stay marked
 * on `/account/orders`, so the overview is only active on its own address.
 */
export function isActiveLink(pathname: string, href: string): boolean {
  if (href === '/account') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
