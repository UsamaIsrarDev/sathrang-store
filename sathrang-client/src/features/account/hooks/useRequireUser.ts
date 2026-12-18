'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { authKeys } from '@/features/auth/api';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { guardRedirect } from '../account-state';

/**
 * For pages that need a logged-in user. While the session is restored nothing is decided,
 * so a customer is not sent to the login page for a moment. A visitor is sent there with
 * the page to come back to. The API still refuses everything without a login. A customer
 * who logs out on this page goes to the home page instead: they chose to leave. That needs
 * both facts, a user was here and Log out was pressed, so an old log out (on another page)
 * or a session that ran out does not count.
 */
export function useRequireUser() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isLoading } = useAuth();
  const hadUser = useRef(false);

  useEffect(() => {
    if (user) {
      hadUser.current = true;
      return;
    }
    if (isLoading) return;
    const loggedOut = queryClient.getQueryData<boolean>(authKeys.signedOut) === true;
    router.replace(guardRedirect(pathname, hadUser.current && loggedOut));
  }, [isLoading, user, pathname, router, queryClient]);

  return { user, isChecking: isLoading || !user };
}
