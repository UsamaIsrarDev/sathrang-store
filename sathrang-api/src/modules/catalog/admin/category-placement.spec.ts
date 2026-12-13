import { MAX_DEPTH } from '../category-tree';
import { assertValidParent, type CategoryLink } from './category-placement';

/** c1 is top-level, c2 is under c1, and so on. */
const chain = (length: number, prefix = 'c'): CategoryLink[] =>
  Array.from({ length }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    parentId: i === 0 ? null : `${prefix}${i}`,
  }));

describe('assertValidParent', () => {
  it('accepts a new category under an existing one', () => {
    expect(() => assertValidParent(chain(2), 'c2')).not.toThrow();
  });

  it('allows the last level and refuses one more', () => {
    expect(() =>
      assertValidParent(chain(MAX_DEPTH - 1), `c${MAX_DEPTH - 1}`),
    ).not.toThrow();
    expect(() =>
      assertValidParent(chain(MAX_DEPTH), `c${MAX_DEPTH}`),
    ).toThrow();
  });

  it('counts the children that move along', () => {
    const all = [...chain(MAX_DEPTH - 2), ...chain(3, 'm')];

    expect(() => assertValidParent(all, `c${MAX_DEPTH - 2}`, 'm1')).toThrow();
    expect(() =>
      assertValidParent(all, `c${MAX_DEPTH - 3}`, 'm1'),
    ).not.toThrow();
  });

  it.each(['c1', 'c3', 'unknown'])('refuses %s as parent of c1', (parent) => {
    expect(() => assertValidParent(chain(3), parent, 'c1')).toThrow();
  });
});
