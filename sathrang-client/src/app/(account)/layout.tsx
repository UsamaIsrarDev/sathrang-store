import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { AccountShell } from '@/features/account/components/AccountShell';

// Every page of the account is private.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      {/* The shell reads the address (usePathname), which a page like /account/orders/[number]
          only knows at request time. The fallback is the shell's own loading line, so nothing jumps. */}
      <Suspense
        fallback={
          <p role="status" className="mx-auto max-w-7xl px-4 py-8 text-muted">
            Loading your account…
          </p>
        }
      >
        <AccountShell>{children}</AccountShell>
      </Suspense>
    </>
  );
}
