// The access token lives only in memory, never in browser storage.
let accessToken: string | null = null;
let onExpired: (() => void) | null = null;

export const getAccessToken = () => accessToken;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** The auth provider registers what happens when the session is over. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onExpired = handler;
}

export function expireSession(): void {
  accessToken = null;
  onExpired?.();
}
