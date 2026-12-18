import { describe, expect, it } from 'vitest';
import { readOrderEmail, saveOrderEmail } from './order-email';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('order email', () => {
  it('gives back the email saved for that order', () => {
    const store = memory();
    saveOrderEmail(1042, 'guest@example.com', store);
    expect(readOrderEmail(1042, store)).toBe('guest@example.com');
  });
  it('keeps each order apart', () => {
    const store = memory();
    saveOrderEmail(1, 'a@example.com', store);
    expect(readOrderEmail(2, store)).toBeUndefined();
  });
  it('does not fail when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => saveOrderEmail(1, 'a@example.com', blocked)).not.toThrow();
    expect(readOrderEmail(1, blocked)).toBeUndefined();
    expect(readOrderEmail(1, undefined)).toBeUndefined();
  });
});
