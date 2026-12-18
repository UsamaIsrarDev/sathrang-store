'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => undefined;

/**
 * False on the server and while React hydrates, true afterwards.
 * Anything that reads the query cache must wait for it: a late-hydrating part of the
 * page (inside a Suspense boundary) could find data that the server HTML did not have,
 * and React does not repair a mismatched attribute such as `disabled`.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
