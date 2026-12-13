export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MESSAGE =
  'slug may only contain lowercase letters, numbers and single hyphens';
export const SLUG_MAX = 100;

/** "Stone & Sage" -> "stone-and-sage". Empty when nothing usable is left. */
export function slugify(name: string): string {
  return (
    name
      // Splits "é" into "e" and an accent mark, which is then removed.
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, SLUG_MAX)
      .replace(/-+$/, '')
  );
}
