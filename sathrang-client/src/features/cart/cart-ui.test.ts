import { afterEach, describe, expect, it } from 'vitest';
import {
  cartDrawer,
  closeCartDrawer,
  dismissMergeNotice,
  mergeNotice,
  openCartDrawer,
  showMergeNotice,
} from './cart-ui';
import type { MergeResult } from './types';

afterEach(() => {
  cartDrawer.set({ open: false, everOpened: false });
  dismissMergeNotice();
});

const merged = (adjustments: MergeResult['adjustments']): MergeResult => ({
  items: [],
  itemCount: 0,
  subtotalCents: 0,
  currency: 'EUR',
  guestToken: null,
  adjustments,
});

describe('the cart drawer', () => {
  it('is closed at the start', () => {
    expect(cartDrawer.get()).toEqual({ open: false, everOpened: false });
  });
  it('opens, and stays in the page after it is closed', () => {
    openCartDrawer();
    expect(cartDrawer.get()).toEqual({ open: true, everOpened: true });
    closeCartDrawer();
    expect(cartDrawer.get()).toEqual({ open: false, everOpened: true });
  });
});

describe('the merge notice', () => {
  it('shows nothing when everything was added', () => {
    showMergeNotice(merged([]));
    expect(mergeNotice.get()).toBeNull();
  });
  it('shows nothing when there was no guest cart', () => {
    showMergeNotice(null);
    expect(mergeNotice.get()).toBeNull();
  });
  it('shows a line for each adjustment until it is dismissed', () => {
    showMergeNotice(merged([{ variantId: 'v1', requested: 3, added: 1 }]));
    expect(mergeNotice.get()).toHaveLength(1);
    dismissMergeNotice();
    expect(mergeNotice.get()).toBeNull();
  });
});
