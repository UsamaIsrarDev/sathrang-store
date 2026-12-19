import Link from 'next/link';
import { Suspense } from 'react';
import { AuthStatus } from '@/features/auth/components/AuthStatus';
import { getMenuCategories } from '@/features/catalog/api';
import { CartBadge } from '@/features/cart/components/CartBadge';
import { SITE_NAME } from '@/config/site';
import { DesktopNav } from './DesktopNav';
import { MobileMenu } from './MobileMenu';
import { SearchForm } from './SearchForm';

/**
 * The top of the storefront and of the customer account: the menu button (below `lg`), the
 * logo, the account link and the cart, and under them the categories (from `lg`).
 * The categories come from the API inside `Suspense`, so the header opens at once.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-1 md:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <Suspense fallback={<span aria-hidden="true" className="inline-block min-h-11 w-14 lg:hidden" />}>
            <MobileMenuWithCategories />
          </Suspense>
          <Link href="/" className="font-heading text-2xl font-semibold">
            {SITE_NAME}
          </Link>
        </div>
        <SearchForm className="mx-4 hidden max-w-md flex-1 lg:block" />
        <div className="flex items-center gap-4 text-sm">
          <AuthStatus />
          <CartBadge />
        </div>
      </div>
      <Suspense fallback={<div aria-hidden="true" className="hidden min-h-12 border-t border-border lg:block" />}>
        <DesktopNav />
      </Suspense>
    </header>
  );
}

async function MobileMenuWithCategories() {
  return <MobileMenu categories={await getMenuCategories()} />;
}
