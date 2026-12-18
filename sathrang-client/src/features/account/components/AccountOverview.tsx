'use client';

import { useAuth } from '@/features/auth/hooks/useAuth';

/** The first page of the account. The latest orders and the default address join it later. */
export function AccountOverview() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <section aria-labelledby="overview-heading" className="space-y-2">
      <h1 id="overview-heading" className="text-4xl">
        Hello, {user.firstName}
      </h1>
      <p className="text-muted">{user.email}</p>
    </section>
  );
}
