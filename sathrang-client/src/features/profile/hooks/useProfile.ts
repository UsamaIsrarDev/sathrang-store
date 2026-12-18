'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authKeys, type AuthUser } from '@/features/auth/api';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { changePassword, fetchProfile, profileKeys, updateProfile } from '../api';

/** The customer's whole profile. A guest has none, so nothing is requested. */
export function useProfile() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: profileKeys.of(user?.id ?? 'guest'),
    queryFn: fetchProfile,
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  return {
    profile: query.data,
    isLoading: Boolean(user) && query.isPending,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}

/** The API answers with the profile as it is now, which replaces the one in the cache. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: updateProfile,
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKeys.of(profile.id), profile);
      // The name in the header and the greeting come from the user kept for the session.
      queryClient.setQueryData<AuthUser | null>(authKeys.me, (current) =>
        current && current.id === user?.id
          ? { ...current, firstName: profile.firstName, lastName: profile.lastName }
          : current,
      );
    },
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: changePassword });
}
