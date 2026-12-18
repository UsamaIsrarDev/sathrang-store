'use client';

import Link from 'next/link';
import { useStore } from '@/lib/store/create-store';
import { dismissMergeNotice, mergeNotice } from '../cart-ui';

/**
 * Shown after login when the guest cart could not be added in full. It stays until it is
 * dismissed, because the customer may be sent to another page first.
 */
export function MergeNotice() {
  const lines = useStore(mergeNotice);
  if (!lines) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-md space-y-3 rounded-lg border border-border bg-surface-raised p-4 shadow-lg"
    >
      <p className="font-medium">Some items from your cart could not be added in full:</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Link href="/cart" onClick={dismissMergeNotice} className="text-primary underline">
          View cart
        </Link>
        <button type="button" onClick={dismissMergeNotice} className="min-h-11 underline">
          Dismiss
        </button>
      </div>
    </div>
  );
}
