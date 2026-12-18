'use client';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { DefaultAddresses } from './DefaultAddresses';
import { LatestOrders } from './LatestOrders';

/** The first page of the account: a greeting, the latest orders and the default addresses. */
export function AccountOverview() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-10">
      <section aria-labelledby="overview-heading" className="space-y-2">
        <h1 id="overview-heading" className="text-4xl">
          Hello, {user.firstName}
        </h1>
        <p className="text-muted">{user.email}</p>
      </section>

      <LatestOrders />
      <DefaultAddresses />
    </div>
  );
}
