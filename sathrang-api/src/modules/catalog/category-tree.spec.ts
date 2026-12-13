import type { Category } from '../../generated/prisma/client';
import { buildCategoryTree, findCategoryDetail } from './category-tree';

function cat(change: Partial<Category> & { slug: string }): Category {
  return {
    id: `id-${change.slug}`,
    name: change.slug,
    description: null,
    imageUrl: null,
    parentId: null,
    position: 0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...change,
  } as Category;
}

const incense = cat({ slug: 'incense', name: 'Incense', position: 1 });
const sticks = cat({
  slug: 'sticks',
  name: 'Sticks',
  parentId: incense.id,
  position: 1,
});
const resins = cat({
  slug: 'resins',
  name: 'Resins',
  parentId: incense.id,
  position: 0,
});
const cones = cat({ slug: 'cones', name: 'Cones', parentId: sticks.id });
const stones = cat({ slug: 'stones', name: 'Stones', position: 0 });
const all = [incense, sticks, resins, cones, stones];

const slugs = (nodes: { slug: string }[]) => nodes.map((x) => x.slug);

describe('buildCategoryTree', () => {
  it('nests children under their parent, ordered by position', () => {
    const tree = buildCategoryTree(all);

    expect(slugs(tree)).toEqual(['stones', 'incense']);
    const incenseNode = tree[1];
    expect(slugs(incenseNode.children)).toEqual(['resins', 'sticks']);
    expect(slugs(incenseNode.children[1].children)).toEqual(['cones']);
    expect(tree[0].children).toEqual([]);
  });

  it('orders by name when the positions are equal, whatever the input order', () => {
    const a = cat({ slug: 'a', name: 'Banana' });
    const b = cat({ slug: 'b', name: 'Apple' });

    expect(slugs(buildCategoryTree([a, b]))).toEqual(['b', 'a']);
    expect(slugs(buildCategoryTree([b, a]))).toEqual(['b', 'a']);
  });

  it('leaves out a category whose parent is not active, with its subtree', () => {
    // `sticks` is inactive, so it is not in the list: cones go with it.
    const tree = buildCategoryTree([incense, resins, cones, stones]);

    const incenseNode = tree.find((x) => x.slug === 'incense');
    expect(slugs(incenseNode?.children ?? [])).toEqual(['resins']);
    expect(JSON.stringify(tree)).not.toContain('cones');
  });

  it('drops a loop (A under B under A) instead of running forever', () => {
    const a = cat({ slug: 'a', parentId: 'id-b' });
    const b = cat({ slug: 'b', parentId: 'id-a' });

    expect(buildCategoryTree([a, b, stones])).toEqual([
      expect.objectContaining({ slug: 'stones' }),
    ]);
  });

  it('does not change the list it is given', () => {
    const input = [incense, stones];
    buildCategoryTree(input);
    expect(input).toEqual([incense, stones]);
  });

  it('returns an empty tree for no categories', () => {
    expect(buildCategoryTree([])).toEqual([]);
  });
});

describe('findCategoryDetail', () => {
  it('gives the breadcrumb from the top-level category down', () => {
    const detail = findCategoryDetail(all, 'cones');

    expect(detail?.breadcrumb).toEqual([
      { name: 'Incense', slug: 'incense' },
      { name: 'Sticks', slug: 'sticks' },
      { name: 'Cones', slug: 'cones' },
    ]);
  });

  it('has only itself in the breadcrumb at the top level', () => {
    expect(findCategoryDetail(all, 'stones')?.breadcrumb).toEqual([
      { name: 'Stones', slug: 'stones' },
    ]);
  });

  it('lists the direct active children, in order, without grandchildren', () => {
    const detail = findCategoryDetail(all, 'incense');

    expect(slugs(detail?.children ?? [])).toEqual(['resins', 'sticks']);
    expect(detail?.children[1].children).toEqual([]);
  });

  it('is null for an unknown slug', () => {
    expect(findCategoryDetail(all, 'nope')).toBeNull();
  });

  it('is null when an ancestor is not active', () => {
    expect(
      findCategoryDetail([incense, resins, cones, stones], 'cones'),
    ).toBeNull();
  });

  it('is null for a loop', () => {
    const a = cat({ slug: 'a', parentId: 'id-b' });
    const b = cat({ slug: 'b', parentId: 'id-a' });

    expect(findCategoryDetail([a, b], 'a')).toBeNull();
  });

  it('has no parentId or children-of-self leak in the object', () => {
    const detail = findCategoryDetail(all, 'sticks');

    expect(detail).not.toHaveProperty('parentId');
    expect(detail).not.toHaveProperty('isActive');
  });
});
