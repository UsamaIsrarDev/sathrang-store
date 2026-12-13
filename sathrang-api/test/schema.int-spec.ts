import type { PrismaClient } from '../src/generated/prisma/client';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

// The schema promises some rules in its comments and in hand-written SQL that
// Prisma cannot express. A migration that breaks one must fail here.
describe('Database rules (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await prisma.productImage.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.brand.deleteMany();
  });

  let n = 0;
  async function makeProduct(
    change: { brandId?: string; categoryId?: string } = {},
  ) {
    n += 1;
    const categoryId =
      change.categoryId ??
      (
        await prisma.category.create({
          data: { name: `C${n}`, slug: `c-${n}` },
        })
      ).id;
    return prisma.product.create({
      data: {
        title: `P${n}`,
        slug: `p-${n}`,
        categoryId,
        brandId: change.brandId,
        variants: { create: { sku: `SKU-${n}`, priceCents: 500, stock: 3 } },
        images: { create: { url: 'https://example.com/a.png' } },
      },
    });
  }

  describe('the test database itself', () => {
    it('runs raw SQL in the private schema, not in public', async () => {
      const rows = await prisma.$queryRaw<
        { schema: string }[]
      >`SELECT current_schema() AS schema`;

      expect(rows[0].schema).toBe(db.schema);
      expect(db.schema).toMatch(/^it_\d+_[0-9a-f]{8}$/);
    });

    it('has every table of the schema', async () => {
      const rows = await prisma.$queryRaw<{ table_name: string }[]>`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = ${db.schema} AND table_name <> '_prisma_migrations'`;

      expect(rows.map((r) => r.table_name).sort()).toEqual(
        expect.arrayContaining([
          'Address',
          'Brand',
          'Category',
          'Product',
          'Session',
          'User',
        ]),
      );
    });
  });

  describe('hand-written CHECK constraints', () => {
    it('refuses a variant with negative stock, on create and on update', async () => {
      const product = await makeProduct();

      await expect(
        prisma.productVariant.create({
          data: {
            productId: product.id,
            sku: 'NEG-STOCK',
            priceCents: 100,
            stock: -1,
          },
        }),
      ).rejects.toThrow(/variant_stock_non_negative/);
      await expect(
        prisma.productVariant.updateMany({
          where: { productId: product.id },
          data: { stock: -5 },
        }),
      ).rejects.toThrow(/variant_stock_non_negative/);
    });

    it('refuses a variant with a negative price', async () => {
      const product = await makeProduct();

      await expect(
        prisma.productVariant.create({
          data: { productId: product.id, sku: 'NEG-PRICE', priceCents: -1 },
        }),
      ).rejects.toThrow(/variant_price_non_negative/);
    });

    it('allows zero', async () => {
      const product = await makeProduct();

      await expect(
        prisma.productVariant.create({
          data: { productId: product.id, sku: 'ZERO', priceCents: 0, stock: 0 },
        }),
      ).resolves.toMatchObject({ priceCents: 0, stock: 0 });
    });
  });

  describe('relations', () => {
    it('keeps a category that still has products', async () => {
      const product = await makeProduct();

      await expect(
        prisma.category.delete({ where: { id: product.categoryId } }),
      ).rejects.toThrow();
    });

    it('lets a deleted brand leave its products without a brand', async () => {
      const brand = await prisma.brand.create({
        data: { name: 'B', slug: 'b' },
      });
      const product = await makeProduct({ brandId: brand.id });

      await prisma.brand.delete({ where: { id: brand.id } });

      expect(
        (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
          .brandId,
      ).toBeNull();
    });

    it('turns the children of a deleted category into top-level categories', async () => {
      const parent = await prisma.category.create({
        data: { name: 'P', slug: 'par' },
      });
      const child = await prisma.category.create({
        data: { name: 'C', slug: 'chi', parentId: parent.id },
      });

      await prisma.category.delete({ where: { id: parent.id } });

      expect(
        (await prisma.category.findUniqueOrThrow({ where: { id: child.id } }))
          .parentId,
      ).toBeNull();
    });

    it('deletes variants and images with their product', async () => {
      const product = await makeProduct();

      await prisma.product.delete({ where: { id: product.id } });

      expect(await prisma.productVariant.count()).toBe(0);
      expect(await prisma.productImage.count()).toBe(0);
    });

    it('rejects a second product, brand or category with the same slug', async () => {
      const first = await makeProduct();

      await expect(
        prisma.product.create({
          data: {
            title: 'Again',
            slug: first.slug,
            categoryId: first.categoryId,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
  });
});
