'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { addressKeys, createAddress, fetchAddresses } from '../api';

/** The customer's saved addresses. A guest has none, so nothing is requested. */
export function useAddresses() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: addressKeys.of(user?.id ?? 'guest'),
    queryFn: fetchAddresses,
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  return {
    addresses: query.data ?? [],
    isLoading: Boolean(user) && query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useCreateAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createAddress,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: addressKeys.all }),
  });
}
