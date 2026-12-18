'use client';

import type { ReactNode } from 'react';
import { useRequireUser } from '../hooks/useRequireUser';
import { AccountNav } from './AccountNav';

/** The frame of every account page: the menu, and the page only for a logged-in user. */
export function AccountShell({ children }: { children: ReactNode }) {
  const { isChecking } = useRequireUser();

  if (isChecking) {
    return (
      <p role="status" className="mx-auto max-w-7xl px-4 py-8 text-muted">
        Loading your account…
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-7xl gap-8 px-4 py-8 md:grid md:grid-cols-[14rem_1fr]">
      <div className="mb-6 md:mb-0">
        <AccountNav />
      </div>
      <div>{children}</div>
    </div>
  );
}
