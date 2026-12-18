/**
 * A guest finds their order again by number and email. Stripe sends the browser back with
 * only the number (an email must not be in an address), so the email is kept for this tab
 * only. It is gone when the tab closes.
 */
const key = (number: number) => `order-email:${number}`;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function sessionStore(): Store | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined; // storage can be blocked
  }
}

export function saveOrderEmail(number: number, email: string, store: Store | undefined = sessionStore()): void {
  try {
    store?.setItem(key(number), email);
  } catch {
    // The order is placed either way; the guest then waits for the email we send.
  }
}

export function readOrderEmail(number: number, store: Store | undefined = sessionStore()): string | undefined {
  try {
    return store?.getItem(key(number)) ?? undefined;
  } catch {
    return undefined;
  }
}
