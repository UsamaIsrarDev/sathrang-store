import { insertAt, isSameSet } from './product-image-rules';

describe('insertAt', () => {
  const ids = ['a', 'b', 'c'];

  it('adds last when no position is given', () => {
    expect(insertAt(ids, 'x')).toEqual(['a', 'b', 'c', 'x']);
  });

  it('adds first at position 0 and keeps the order of the rest', () => {
    expect(insertAt(ids, 'x', 0)).toEqual(['x', 'a', 'b', 'c']);
  });

  it('adds in the middle', () => {
    expect(insertAt(ids, 'x', 2)).toEqual(['a', 'b', 'x', 'c']);
  });

  it('adds last when the position is past the end', () => {
    expect(insertAt(ids, 'x', 9)).toEqual(['a', 'b', 'c', 'x']);
  });

  it('works on an empty list and does not change its input', () => {
    expect(insertAt([], 'x', 3)).toEqual(['x']);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});

describe('isSameSet', () => {
  it('accepts the same ids in any order', () => {
    expect(isSameSet(['a', 'b', 'c'], ['c', 'a', 'b'])).toBe(true);
    expect(isSameSet([], [])).toBe(true);
  });

  it('rejects a missing, an extra and an unknown id', () => {
    expect(isSameSet(['a', 'b'], ['a'])).toBe(false);
    expect(isSameSet(['a'], ['a', 'b'])).toBe(false);
    expect(isSameSet(['a', 'b'], ['a', 'z'])).toBe(false);
  });

  it('rejects a repeated id even when the length matches', () => {
    expect(isSameSet(['a', 'b'], ['a', 'a'])).toBe(false);
  });
});
