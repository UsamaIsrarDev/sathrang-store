/** Turns integer minor units from the API into text, for any currency. */
export function formatPrice(cents: number, currency: string, locale = 'en'): string {
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(cents / 10 ** digits);
}
