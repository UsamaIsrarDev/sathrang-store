import type { Category } from '../../generated/prisma/client';

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  children: CategoryNode[];
}

export interface BreadcrumbItem {
  name: string;
  slug: string;
}

export interface CategoryDetail extends Omit<CategoryNode, 'children'> {
  /** From the top-level category down to this one, this one included. */
  breadcrumb: BreadcrumbItem[];
  /** Direct children that are active. */
  children: CategoryNode[];
}

// Far deeper than any shop menu. It only stops a loop in bad data (a category
// that is its own ancestor) from running forever.
export const MAX_DEPTH = 10;

function toNode(category: Category): CategoryNode {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    imageUrl: category.imageUrl,
    children: [],
  };
}

/** Same order everywhere: `position` first, then the name. */
function byPositionThenName(a: Category, b: Category): number {
  return a.position - b.position || a.name.localeCompare(b.name);
}

/**
 * Builds the nested tree from the ACTIVE categories. A category whose parent
 * is inactive (or missing from the list) is left out together with its whole
 * subtree: hiding a category hides what is below it.
 */
export function buildCategoryTree(active: Category[]): CategoryNode[] {
  const sorted = [...active].sort(byPositionThenName);
  const nodes = new Map(sorted.map((c) => [c.id, toNode(c)]));
  const roots: CategoryNode[] = [];

  for (const category of sorted) {
    const node = nodes.get(category.id) as CategoryNode;
    if (category.parentId === null) {
      roots.push(node);
    } else {
      nodes.get(category.parentId)?.children.push(node);
    }
  }

  // A cycle (A under B under A) has no root, so it never reaches the roots and
  // is dropped on its own. Cut anything deeper than MAX_DEPTH to be safe.
  const cut = (list: CategoryNode[], depth: number): void => {
    for (const node of list) {
      if (depth >= MAX_DEPTH) {
        node.children = [];
      } else {
        cut(node.children, depth + 1);
      }
    }
  };
  cut(roots, 1);
  return roots;
}

/**
 * The details of one category, or `null` when it is unknown, inactive, or has
 * an inactive (or missing) ancestor, which is exactly "not in the tree".
 */
export function findCategoryDetail(
  active: Category[],
  slug: string,
): CategoryDetail | null {
  const byId = new Map(active.map((c) => [c.id, c]));
  const target = active.find((c) => c.slug === slug);
  if (!target) {
    return null;
  }

  const breadcrumb: BreadcrumbItem[] = [];
  let current: Category | undefined = target;
  for (let depth = 0; current; depth++) {
    if (depth >= MAX_DEPTH) {
      return null;
    }
    breadcrumb.unshift({ name: current.name, slug: current.slug });
    if (current.parentId === null) {
      const children = active
        .filter((c) => c.parentId === target.id)
        .sort(byPositionThenName)
        .map(toNode);
      const { children: _unused, ...node } = toNode(target);
      return { ...node, breadcrumb, children };
    }
    current = byId.get(current.parentId);
  }
  // The chain ended at a parent that is not active.
  return null;
}
