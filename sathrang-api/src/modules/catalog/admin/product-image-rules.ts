/** The most images one product can have. */
export const MAX_PRODUCT_IMAGES = 10;

/**
 * The image order after adding `id`. Without a position the image goes last;
 * a position past the end also means last. The others keep their order.
 */
export function insertAt(
  ids: readonly string[],
  id: string,
  position?: number,
): string[] {
  const order = [...ids];
  order.splice(position === undefined ? order.length : position, 0, id);
  return order;
}

/** True when `requested` lists every id of `current` exactly once. */
export function isSameSet(
  current: readonly string[],
  requested: readonly string[],
): boolean {
  if (current.length !== requested.length) return false;
  const known = new Set(current);
  return (
    new Set(requested).size === requested.length &&
    requested.every((id) => known.has(id))
  );
}
