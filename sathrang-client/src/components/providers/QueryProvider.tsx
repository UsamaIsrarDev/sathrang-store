'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { authKeys } from '@/features/auth/api';
import { ApiError } from '@/lib/api/api-error';
import { setSessionExpiredHandler } from '@/lib/api/session';

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // No retry on 4xx; two retries on network errors and 5xx.
            retry: (count, error) =>
              !(error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500) &&
              count < 2,
          },
        },
      }),
  );

  useEffect(() => {
    setSessionExpiredHandler(() => client.setQueryData(authKeys.me, null));
    return () => setSessionExpiredHandler(null);
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
