'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { fetchWishlist, wishlistKeys } from '../api';

/** The customer's saved products. A guest has none, so nothing is requested. */
export function useWishlist() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: wishlistKeys.of(user?.id ?? 'guest'),
    queryFn: fetchWishlist,
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  return {
    entries: query.data ?? [],
    isLoading: Boolean(user) && query.isPending,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
