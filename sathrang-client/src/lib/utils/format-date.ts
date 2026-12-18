/** A date for people, such as `19 Dec 2026`. The zone can be fixed so a test does not depend on the machine. */
export function formatDate(iso: string, locale = 'en-GB', timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }).format(new Date(iso));
}
