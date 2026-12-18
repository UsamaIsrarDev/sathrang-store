import { describe, expect, it, vi } from 'vitest';
import { createStore } from './create-store';

describe('createStore', () => {
  it('starts with the given value and holds the one that was set', () => {
    const store = createStore(1);
    expect(store.get()).toBe(1);
    store.set(2);
    expect(store.get()).toBe(2);
  });
  it('tells the listeners when the value changes, and not when it is the same', () => {
    const store = createStore({ open: false });
    const listener = vi.fn();
    store.subscribe(listener);
    const value = { open: true };
    store.set(value);
    store.set(value);
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it('stops telling a listener that unsubscribed', () => {
    const store = createStore(0);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set(1);
    expect(listener).not.toHaveBeenCalled();
  });
});
