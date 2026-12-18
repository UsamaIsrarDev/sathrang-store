'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { refreshSession } from '@/lib/api/client';
import { getAccessToken, setAccessToken } from '@/lib/api/session';
import { authKeys, fetchMe, logout } from '../api';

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

  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      setAccessToken(null);
      // Drop everything that belonged to this user.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
      // Before the user is cleared, so a page that sees no user can read why.
      queryClient.setQueryData(authKeys.signedOut, true);
      queryClient.setQueryData(authKeys.me, null);
    },
  });

  return { user: me.data ?? null, isLoading: me.isPending, signOut };
}
