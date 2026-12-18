'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { loginPath } from '../account-state';

/**
 * For pages that need a logged-in user. While the session is restored nothing is decided,
 * so a customer is not sent to the login page for a moment. A visitor is sent there with
 * the page to come back to. The API still refuses everything without a login.
 */
export function useRequireUser() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.replace(loginPath(pathname));
  }, [isLoading, user, pathname, router]);

  return { user, isChecking: isLoading || !user };
}
