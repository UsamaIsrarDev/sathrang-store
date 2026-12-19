/** The longest search text the API accepts (`GET /products?search=`). */
export const SEARCH_MAX_LENGTH = 100;

/**
 * The search text of `/search?q=`, from an address that anyone can write.
 * Blanks around and inside are tidied, the NUL character (which the API refuses) is dropped
 * and the text is cut to the length the API accepts. Nothing usable gives an empty string.
 */
export function parseSearchTerm(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return '';
  return value.replaceAll('\0', '').replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX_LENGTH).trim();
}
