'use client';

import Link from 'next/link';
import { cartLinkLabel } from '../cart-state';
import { useCart } from '../hooks/useCart';

export function CartBadge() {
  const count = useCart().cart?.itemCount ?? 0;
  return (
    <Link
      href="/cart"
      aria-label={cartLinkLabel(count)}
      className="inline-flex min-h-11 items-center gap-2"
    >
      Cart
      {count > 0 && (
        <span
          aria-hidden="true"
          className="rounded-full bg-primary px-2 py-0.5 text-xs text-on-primary"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
