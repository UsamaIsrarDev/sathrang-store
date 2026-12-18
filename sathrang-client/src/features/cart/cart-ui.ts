import { createStore } from '@/lib/store/create-store';
import { mergeNoticeLines } from './cart-state';
import type { MergeResult } from './types';

/** `everOpened` keeps the drawer in the page once it has been used, so closing it can return the focus. */
export const cartDrawer = createStore({ open: false, everOpened: false });

export function openCartDrawer(): void {
  cartDrawer.set({ open: true, everOpened: true });
}

export function closeCartDrawer(): void {
  cartDrawer.set({ ...cartDrawer.get(), open: false });
}

/** The lines of the notice about a guest cart that could not be added in full, or null for none. */
export const mergeNotice = createStore<string[] | null>(null);

/** After login: tell the customer about what the merge could not add. Nothing to tell shows nothing. */
export function showMergeNotice(result: MergeResult | null): void {
  const lines = result ? mergeNoticeLines(result) : [];
  mergeNotice.set(lines.length > 0 ? lines : null);
}

export function dismissMergeNotice(): void {
  mergeNotice.set(null);
}
