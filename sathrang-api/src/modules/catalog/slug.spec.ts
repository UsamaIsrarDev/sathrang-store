import { SLUG_PATTERN, slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Stone & Sage', 'stone-and-sage'],
    ['  Crème Brûlée  ', 'creme-brulee'],
    ['Palo Santo (50g)!', 'palo-santo-50g'],
    ['***', ''],
  ])('turns %j into %j', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });

  it('cuts long names without leaving a hyphen at the end', () => {
    const slug = slugify(`${'a'.repeat(99)} bcd`);

    expect(slug).toHaveLength(99);
    expect(slug).toMatch(SLUG_PATTERN);
  });
});
