'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { fetchQuote, quoteKeys } from '../api';

/**
 * The totals of the order, from the API and never from local maths. The API allows 20
 * quotes a minute, so a quote stays fresh for 30 seconds and a window focus does not
 * ask again. While a new code is priced, the old totals stay visible but `isUpdating`.
 */
export function useQuote(couponCode: string | undefined, enabled: boolean) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: quoteKeys.of(user?.id ?? 'guest', couponCode),
    queryFn: () => fetchQuote(couponCode),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });

  return {
    quote: query.data,
    isLoading: enabled && query.isPending,
    isUpdating: query.isPlaceholderData,
    error: query.error,
    refetch: query.refetch,
  };
}
