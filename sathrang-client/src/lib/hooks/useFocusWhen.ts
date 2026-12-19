'use client';

import { useEffect, useRef } from 'react';

/**
 * Moves the keyboard focus to the element once `active` is true. For a form that is replaced by
 * a message: the button that was pressed is gone, and focus would otherwise fall back to the page.
 */
export function useFocusWhen<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (active) ref.current?.focus();
  }, [active]);
  return ref;
}
