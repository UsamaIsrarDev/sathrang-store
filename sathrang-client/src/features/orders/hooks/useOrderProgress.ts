'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/api/api-error';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { fetchOrder, orderKeys, trackOrder } from '../api';
import { readOrderEmail } from '../order-email';
import { paymentOutcome, POLL_INTERVAL_MS, POLL_LIMIT_MS } from '../order-state';

/**
 * One order, for the checkout result pages. A customer reads it with their account, a
 * guest with the number and the email kept in this tab. With `poll` it asks again every
 * 2 seconds while the order waits for its payment, and gives up after 60.
 */
export function useOrderProgress(number: number | null, poll: boolean) {
  const { user, isLoading: authLoading } = useAuth();
  // Storage exists only in the browser, so the first client render must not read it.
  const hydrated = useHydrated();
  const [timedOut, setTimedOut] = useState(false);

  const storedEmail = hydrated && number !== null ? readOrderEmail(number) : undefined;
  const canRead = number !== null && hydrated && !authLoading && Boolean(user ?? storedEmail);

  const query = useQuery({
    queryKey: orderKeys.progress(user?.id ?? 'guest', number ?? 0),
    queryFn: () => (user ? fetchOrder(number as number) : trackOrder(number as number, storedEmail as string)),
    enabled: canRead,
    staleTime: 0,
    retry: (count, error) =>
      count < 2 && !(error instanceof ApiError && [401, 403, 404].includes(error.statusCode)),
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      const waiting = !status || paymentOutcome(status) === 'waiting';
      return poll && !timedOut && waiting ? POLL_INTERVAL_MS : false;
    },
  });

  // The 60 seconds start when the first read can be made.
  useEffect(() => {
    if (!poll || !canRead) return;
    const timer = setTimeout(() => setTimedOut(true), POLL_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [poll, canRead]);

  return {
    order: query.data,
    contactEmail: query.data?.email ?? storedEmail,
    isCustomer: Boolean(user),
    /** The session or the page is still being set up. */
    isSettingUp: authLoading || !hydrated,
    /** A guest on a device that does not have the email: the order cannot be shown. */
    cannotRead: !authLoading && hydrated && number !== null && !canRead,
    timedOut,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
