'use client';

import Link from 'next/link';
import { loginPath } from '@/features/account/account-state';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useWishlistToggle } from '../hooks/useWishlistToggle';

const STYLE =
  'inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong px-4 text-sm font-medium hover:bg-surface disabled:opacity-60';

/** The wishlist heart of the product page. A visitor is sent to log in and comes back here. */
export function WishlistButton({ productId, slug }: { productId: string; slug: string }) {
  const { user, isLoading } = useAuth();

  if (!isLoading && !user) {
    return (
      <Link href={loginPath(`/product/${slug}`)} className={STYLE}>
        <span aria-hidden="true">♡</span> Save to wishlist
      </Link>
    );
  }
  return <SaveButton productId={productId} />;
}

function SaveButton({ productId }: { productId: string }) {
  const { saved, isBusy, error, toggle } = useWishlistToggle(productId);

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={toggle} disabled={isBusy} aria-pressed={saved} className={`${STYLE} self-start`}>
        <span aria-hidden="true">{saved ? '♥' : '♡'}</span> {saved ? 'Saved to wishlist' : 'Save to wishlist'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
