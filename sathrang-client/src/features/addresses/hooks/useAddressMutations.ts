'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { addressKeys, deleteAddress, updateAddress } from '../api';
import type { AddressPatch } from '../types';

/**
 * After a change the list is read again, because a default moves from one address to
 * another. The mutation stays busy until that is done, so the page never shows old flags
 * next to an enabled button.
 */
export function useUpdateAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: AddressPatch }) => updateAddress(v.id, v.body),
    onSettled: (_data, error) => {
      // A `404` means it was deleted somewhere else: the list shows what is left.
      if (!error || (error instanceof ApiError && error.statusCode === 404)) {
        return queryClient.invalidateQueries({ queryKey: addressKeys.all });
      }
    },
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAddress(id),
    onSettled: (_data, error) => {
      if (!error || (error instanceof ApiError && [404, 409].includes(error.statusCode))) {
        return queryClient.invalidateQueries({ queryKey: addressKeys.all });
      }
    },
  });
}
