/**
 * The guest cart token lives in a cookie so it survives a reload and a closed tab.
 * It is not a secret and never a login token: it only names an anonymous cart.
 * The API makes the token; the client never invents one.
 */
export const CART_COOKIE = 'cart_token';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Finds the token in a `document.cookie` string. */
export function parseCartToken(cookies: string): string | undefined {
  for (const part of cookies.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === CART_COOKIE && value.length > 0) {
      try {
        return decodeURIComponent(value.join('=')) || undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function attributes(maxAge: number, secure: boolean): string {
  return `; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

export function cartTokenCookie(token: string, secure: boolean): string {
  return `${CART_COOKIE}=${encodeURIComponent(token)}${attributes(MAX_AGE_SECONDS, secure)}`;
}

export function expiredCartTokenCookie(secure: boolean): string {
  return `${CART_COOKIE}=${attributes(0, secure)}`;
}

const isSecure = () => globalThis.location?.protocol === 'https:';

/** On the server there is no cookie to read: the cart is a browser matter. */
export function getCartToken(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return parseCartToken(document.cookie);
}

export function saveCartToken(token: string): void {
  if (typeof document !== 'undefined') document.cookie = cartTokenCookie(token, isSecure());
}

export function clearCartToken(): void {
  if (typeof document !== 'undefined') document.cookie = expiredCartTokenCookie(isSecure());
}
