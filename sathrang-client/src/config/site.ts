/**
 * Fixed words of the storefront: what the home page says about the shop and the links that
 * are not categories. Categories come from the API, never from here (docs/FRONTEND.md, section 1).
 * Only pages that exist are linked; a link is added when its page is built.
 */

export const SITE_NAME = 'Sathrang';

export const HERO = {
  title: 'Incense, minerals and wellness',
  text: 'A small shop for incense, minerals and wellness products.',
  cta: { label: 'Shop by category', href: '#categories' },
} as const;

/** The "why choose us" points on the home page. Each one describes something the shop does today. */
export const TRUST_POINTS = [
  {
    title: 'Know what you buy',
    text: 'Every product page lists its variants, and its origin when we have it.',
  },
  {
    title: 'No surprises at the end',
    text: 'Shipping and tax are shown before you pay.',
  },
  {
    title: 'Follow your order',
    text: 'Track it with the order number and your email. No account needed.',
  },
  {
    title: 'Safe payment',
    text: 'Cards are handled by Stripe. We never see your card number.',
  },
] as const;

export const FOOTER_ABOUT = 'Incense, minerals and wellness products.';

/** The footer column for customers. */
export const FOOTER_HELP_LINKS = [
  { label: 'About us', href: '/about' },
  { label: 'Track an order', href: '/track-order' },
  { label: 'My account', href: '/account' },
  { label: 'My orders', href: '/account/orders' },
  { label: 'Wishlist', href: '/account/wishlist' },
  { label: 'Cart', href: '/cart' },
] as const;

/** The links of the header that are not categories. */
export const HEADER_LINKS = [
  { label: 'About us', href: '/about' },
  { label: 'Track an order', href: '/track-order' },
] as const;

/**
 * The text of `/about`. Short and limited to what the shop does today; replace it with the
 * real story and values of the shop. Certificates are left out until there is something to show.
 */
export const ABOUT = {
  title: 'About us',
  intro: [
    'Sathrang is a small shop for incense, minerals and wellness products.',
    'Every product page lists its variants and, when we have it, where the product comes from, so you know what you are buying before you add it to the cart.',
  ],
  values: [
    {
      title: 'Clear information',
      text: 'Prices, variants and stock are shown as they are. Shipping and tax appear before you pay.',
    },
    {
      title: 'Your orders, easy to follow',
      text: 'With an account or without one, you can see where your order is.',
    },
    {
      title: 'Your payment details stay private',
      text: 'Card payments go through Stripe. We never see or store your card number.',
    },
  ],
} as const;
