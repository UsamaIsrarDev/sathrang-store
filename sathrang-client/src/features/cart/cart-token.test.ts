import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cartTokenCookie,
  clearCartToken,
  expiredCartTokenCookie,
  getCartToken,
  parseCartToken,
  saveCartToken,
} from './cart-token';

/** A tiny cookie jar: `document.cookie` reads "a=1; b=2" and writes one cookie at a time. */
function stubDocument() {
  const jar = new Map<string, string>();
  vi.stubGlobal('document', {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(line: string) {
      const [pair, ...attrs] = line.split('; ');
      const [name, ...value] = pair.split('=');
      if (attrs.includes('Max-Age=0')) jar.delete(name);
      else jar.set(name, value.join('='));
    },
  });
  return jar;
}

afterEach(() => vi.unstubAllGlobals());

describe('parseCartToken', () => {
  it('finds the token among other cookies', () => {
    expect(parseCartToken('theme=dark; cart_token=g_abc; lang=en')).toBe('g_abc');
  });

  it('gives undefined when there is none, or it is empty', () => {
    expect(parseCartToken('')).toBeUndefined();
    expect(parseCartToken('theme=dark')).toBeUndefined();
    expect(parseCartToken('cart_token=')).toBeUndefined();
  });

  it('does not take a cookie that only ends with the name', () => {
    expect(parseCartToken('old_cart_token=nope')).toBeUndefined();
  });

  it('survives a broken escape', () => {
    expect(parseCartToken('cart_token=%E0%A4%A')).toBeUndefined();
  });
});

describe('cookie text', () => {
  it('lasts 30 days, for this site, without being sent from other sites', () => {
    const text = cartTokenCookie('g_abc', false);
    expect(text).toBe('cart_token=g_abc; Path=/; Max-Age=2592000; SameSite=Lax');
  });

  it('adds Secure on https', () => {
    expect(cartTokenCookie('g_abc', true)).toContain('; Secure');
  });

  it('writes a token with special characters so it reads back the same', () => {
    const token = 'a b;c=d';
    const value = cartTokenCookie(token, false).split(';')[0];
    expect(parseCartToken(value)).toBe(token);
  });

  it('expires at once to delete', () => {
    expect(expiredCartTokenCookie(false)).toContain('Max-Age=0');
  });
});

describe('in the browser', () => {
  it('saves, reads and clears the token', () => {
    stubDocument();
    expect(getCartToken()).toBeUndefined();
    saveCartToken('g_abc');
    expect(getCartToken()).toBe('g_abc');
    clearCartToken();
    expect(getCartToken()).toBeUndefined();
  });

  it('does nothing on the server, where there is no document', () => {
    expect(getCartToken()).toBeUndefined();
    expect(() => saveCartToken('g_abc')).not.toThrow();
    expect(() => clearCartToken()).not.toThrow();
  });
});
