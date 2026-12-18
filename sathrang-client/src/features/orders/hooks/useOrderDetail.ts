'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import { fetchOrderDetail, orderKeys } from '../api';

/** The customer's own order, whole. A number that is not theirs is a `404`, which is not retried. */
export function useOrderDetail(number: number | null) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: orderKeys.detail(user?.id ?? 'guest', number ?? 0),
    queryFn: () => fetchOrderDetail(number as number),
    enabled: Boolean(user) && number !== null,
    retry: (count, error) =>
      count < 2 && !(error instanceof ApiError && [400, 401, 403, 404].includes(error.statusCode)),
  });

  return {
    order: query.data,
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    notFound: query.error instanceof ApiError && [400, 404].includes(query.error.statusCode),
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
