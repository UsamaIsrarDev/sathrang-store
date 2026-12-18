'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dismissMergeNotice } from '@/features/cart/cart-ui';
import { ApiError } from '@/lib/api/api-error';
import { refreshSession } from '@/lib/api/client';
import { getAccessToken, setAccessToken } from '@/lib/api/session';
import { authKeys, fetchMe, logout, logoutAll } from '../api';

/** Restores the session from the refresh cookie. A visitor gets `null`. */
async function loadUser() {
  try {
    if (!getAccessToken()) await refreshSession();
    return await fetchMe();
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) return null;
    throw error;
  }
}

export function useAuth() {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: authKeys.me, queryFn: loadUser, staleTime: Infinity });

  // The same end for both: this device is logged out, here and on every other one or not.
  const endSession = () => {
    setAccessToken(null);
    // Drop everything that belonged to this user.
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
    // Before the user is cleared, so a page that sees no user can read why.
    queryClient.setQueryData(authKeys.signedOut, true);
    dismissMergeNotice();
    queryClient.setQueryData(authKeys.me, null);
  };

  const signOut = useMutation({ mutationFn: logout, onSuccess: endSession });
  /** Revokes every session of the user, so this device is logged out as well. */
  const signOutAll = useMutation({ mutationFn: logoutAll, onSuccess: endSession });

  return { user: me.data ?? null, isLoading: me.isPending, signOut, signOutAll };
}
