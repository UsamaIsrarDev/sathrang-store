import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import { MAX_DEPTH } from '../category-tree';

export interface CategoryLink {
  id: string;
  parentId: string | null;
}

/**
 * Checks that a category (`id` is undefined for a new one) may be put under
 * `parentId`: the parent exists, it is not the category itself or one of its
 * descendants, and the branch does not get deeper than the public tree shows.
 */
export function assertValidParent(
  all: CategoryLink[],
  parentId: string,
  id?: string,
): void {
  const fail = (message: string) => {
    throw new FieldValidationException('parentId', message);
  };
  const byId = new Map(all.map((c) => [c.id, c]));

  let depth = 0;
  for (
    let current: string | null = parentId;
    current !== null;
    current = byId.get(current)?.parentId ?? null
  ) {
    if (current === id) {
      fail('A category cannot be moved under itself or its own children');
    }
    if (!byId.has(current)) fail('Parent category not found');
    depth += 1;
    if (depth >= MAX_DEPTH) break;
  }

  /** Levels of the moved branch, the category itself included. */
  const height = (node: string | undefined, level = 1): number =>
    node === undefined || level >= MAX_DEPTH
      ? level
      : Math.max(
          level,
          ...all
            .filter((c) => c.parentId === node)
            .map((c) => height(c.id, level + 1)),
        );

  if (depth + height(id) > MAX_DEPTH) {
    fail(`Categories can be at most ${MAX_DEPTH} levels deep`);
  }
}
