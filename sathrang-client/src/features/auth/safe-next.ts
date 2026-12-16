/** Only a path on this site, so `?next=` cannot send a user to another one. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || /^\/[/\\]|[\t\r\n]/.test(next)) return '/';
  return next;
}
