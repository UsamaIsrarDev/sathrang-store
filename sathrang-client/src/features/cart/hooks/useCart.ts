'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { cartKeys, fetchCart } from '../api';

/**
 * The cart of the visitor or customer. It waits until the session is known, because
 * before that a logged-in customer would be read as a guest. The owner is part of the
 * key, so logging in or out shows the right cart at once.
 */
export function useCart() {
  const { user, isLoading: authLoading } = useAuth();
  // The server HTML never has cart data, so the first client render must not have it either.
  const hydrated = useHydrated();
  const sessionLoading = authLoading || !hydrated;
  const query = useQuery({
    queryKey: cartKeys.of(user?.id ?? 'guest'),
    queryFn: fetchCart,
    enabled: !sessionLoading,
    staleTime: 0,
  });

  return {
    cart: hydrated ? query.data : undefined,
    isLoading: sessionLoading || query.isPending,
    error: query.error,
    refetch: query.refetch,
    sessionReady: !sessionLoading,
  };
}
