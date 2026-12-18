'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import { fetchQuote, quoteKeys } from '../api';
import { couponErrorMessage, normalizeCoupon } from '../quote-state';

/**
 * The coupon box. A code is tried with a quote: the API checks it like the order will,
 * and the answer already holds the new totals, so a good quote is put in the cache
 * and the page shows it at once.
 */
export function useApplyCoupon(currency: string, onApplied: (code: string) => void) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [input, setInput] = useState('');
  const [emptyError, setEmptyError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (code: string) => {
      const quote = await fetchQuote(code);
      if (!quote.coupon) throw new ApiError(422, 'INVALID_COUPON', 'This code is not valid');
      return quote;
    },
    onSuccess: (quote) => {
      const code = quote.coupon?.code;
      if (!code) return;
      queryClient.setQueryData(quoteKeys.of(user?.id ?? 'guest', code), quote);
      setInput('');
      onApplied(code);
    },
  });

  const change = (value: string) => {
    mutation.reset();
    setEmptyError(null);
    setInput(value);
  };

  const apply = () => {
    const code = normalizeCoupon(input);
    if (!code) {
      setEmptyError('Enter a code');
      return;
    }
    setEmptyError(null);
    mutation.mutate(code);
  };

  return {
    input,
    change,
    apply,
    applying: mutation.isPending,
    error: emptyError ?? (mutation.error ? couponErrorMessage(mutation.error, currency) : null),
  };
}
