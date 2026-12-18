'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import { cancelOrder, orderKeys } from '../api';

/**
 * Cancels the order. The answer is the order as it is now, so the page shows it at once,
 * and the lists (and the checkout read of the same order) are marked old.
 */
export function useCancelOrder(number: number) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const owner = user?.id ?? 'guest';

  return useMutation({
    mutationFn: () => cancelOrder(number),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(owner, number), order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.lists(owner) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.progress(owner, number) });
    },
    onError: (error) => {
      // The order moved on (paid, or already cancelled): show what it is now.
      if (error instanceof ApiError && error.statusCode === 422) {
        void queryClient.invalidateQueries({ queryKey: orderKeys.detail(owner, number) });
      }
    },
  });
}
