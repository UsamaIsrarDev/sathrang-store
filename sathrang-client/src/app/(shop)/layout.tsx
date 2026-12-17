import Link from 'next/link';
import type { ReactNode } from 'react';
import { AuthStatus } from '@/features/auth/components/AuthStatus';

/** The shell of the public storefront. The full header and footer come with the home page. */
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <Link href="/" className="font-heading text-2xl">
            Sathrang
          </Link>
          <AuthStatus />
        </div>
      </header>
      {children}
    </>
  );
}
