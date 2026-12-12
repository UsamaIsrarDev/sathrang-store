import { brands, categories, products } from './seed-data';

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

describe('seed data', () => {
  it('has no duplicate brand names or slugs', () => {
    expect(duplicates(brands.map((b) => b.name))).toEqual([]);
    expect(duplicates(brands.map((b) => b.slug))).toEqual([]);
  });

  it('has no duplicate category, product or SKU keys', () => {
    expect(duplicates(categories.map((c) => c.slug))).toEqual([]);
    expect(duplicates(products.map((p) => p.slug))).toEqual([]);
    expect(
      duplicates(products.flatMap((p) => p.variants.map((v) => v.sku))),
    ).toEqual([]);
  });

  it('lists every parent category before its children', () => {
    const seen = new Set<string>();
    for (const category of categories) {
      if (category.parentSlug) {
        expect(seen.has(category.parentSlug)).toBe(true);
      }
      seen.add(category.slug);
    }
  });

  it('only nests categories one level deep', () => {
    const topLevel = new Set(
      categories.filter((c) => !c.parentSlug).map((c) => c.slug),
    );
    for (const category of categories.filter((c) => c.parentSlug)) {
      expect(topLevel.has(category.parentSlug as string)).toBe(true);
    }
  });

  it('points every product at an existing category and brand', () => {
    const categorySlugs = new Set(categories.map((c) => c.slug));
    const brandSlugs = new Set(brands.map((b) => b.slug));
    for (const product of products) {
      expect(categorySlugs.has(product.categorySlug)).toBe(true);
      if (product.brandSlug) {
        expect(brandSlugs.has(product.brandSlug)).toBe(true);
      }
    }
  });

  it('gives every product at least one variant and one image', () => {
    for (const product of products) {
      expect(product.variants.length).toBeGreaterThanOrEqual(1);
      expect(product.images.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps prices and stock valid (the database CHECK rules)', () => {
    for (const { variants } of products) {
      for (const variant of variants) {
        expect(Number.isInteger(variant.priceCents)).toBe(true);
        expect(variant.priceCents).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(variant.stock)).toBe(true);
        expect(variant.stock).toBeGreaterThanOrEqual(0);
        if (variant.compareAtCents !== undefined) {
          expect(variant.compareAtCents).toBeGreaterThan(variant.priceCents);
        }
      }
    }
  });

  it('includes a published and a draft product', () => {
    const statuses = new Set(products.map((p) => p.status));
    expect(statuses.has('PUBLISHED')).toBe(true);
    expect(statuses.has('DRAFT')).toBe(true);
  });
});
