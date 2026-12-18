'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { fetchOrders, orderKeys } from '../api';
import type { OrdersParams } from '../list-params';

/**
 * One page of the customer's orders. While the next page or filter loads, the old rows
 * stay (dimmed by `isUpdating`) so the list does not jump to a spinner.
 */
export function useOrders(params: OrdersParams) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: orderKeys.list(user?.id ?? 'guest', params),
    queryFn: () => fetchOrders(params),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  return {
    orders: query.data?.data,
    meta: query.data?.meta,
    isLoading: query.isPending,
    isUpdating: query.isPlaceholderData,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
