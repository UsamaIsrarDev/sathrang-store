import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

// HTTP to real SQL: filters, sorting and pagination cannot be proven with the
// in-memory fake.
describe('Catalog: products (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;

  const get = (path: string) =>
    request(app.getHttpServer()).get(`/api/v1/products${path}`);

  async function slugs(query = ''): Promise<string[]> {
    const res = await get(query).expect(200);
    return (res.body.data as { slug: string }[]).map((p) => p.slug);
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    await seed();
  });

  afterAll(async () => {
    await db.close();
  });

  // A new app per test gives every test its own rate limit counter.
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  async function seed() {
    const category = (
      slug: string,
      extra: { parentId?: string; isActive?: boolean } = {},
    ) => prisma.category.create({ data: { slug, name: slug, ...extra } });

    const incense = await category('incense');
    const sticks = await category('sticks', { parentId: incense.id });
    const minerals = await category('minerals');
    const hidden = await category('hidden', { isActive: false });
    const underHidden = await category('under-hidden', { parentId: hidden.id });

    const satya = await prisma.brand.create({
      data: { slug: 'satya', name: 'Satya' },
    });
    const stone = await prisma.brand.create({
      data: { slug: 'stone', name: 'Stone' },
    });
    const retired = await prisma.brand.create({
      data: { slug: 'retired', name: 'Retired', isActive: false },
    });

    type Variant = [price: number, stock: number, compareAt?: number];
    let day = 0;
    const product = (
      slug: string,
      categoryId: string,
      variants: Variant[],
      extra: {
        brandId?: string;
        title?: string;
        description?: string;
        status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
        isFeatured?: boolean;
        isNew?: boolean;
      } = {},
    ) =>
      prisma.product.create({
        data: {
          slug,
          title: slug,
          status: 'PUBLISHED',
          categoryId,
          // Each product is one day newer than the one before.
          createdAt: new Date(Date.UTC(2026, 0, ++day)),
          ...extra,
          variants: {
            create: variants.map(([priceCents, stock, compareAtCents], i) => ({
              sku: `${slug}-${i}`,
              priceCents,
              stock,
              compareAtCents,
              position: i,
            })),
          },
        },
      });

    await product(
      'rose',
      sticks.id,
      [
        [500, 0],
        [2000, 50],
      ],
      {
        brandId: satya.id,
        title: 'Rose Incense',
        isFeatured: true,
      },
    );
    await product('sage', incense.id, [[900, 3, 1200]], {
      brandId: satya.id,
      title: 'White Sage',
      isNew: true,
    });
    await product('quartz', minerals.id, [[1500, 0]], {
      brandId: stone.id,
      title: 'Quartz',
      description: '100% natural crystal',
    });
    await product('amber', minerals.id, [[700, 8]], {
      brandId: retired.id,
      title: 'amber',
    });

    // None of these may ever be visible.
    await product('draft', sticks.id, [[100, 1]], { status: 'DRAFT' });
    await product('archived', sticks.id, [[100, 1]], { status: 'ARCHIVED' });
    await product('in-hidden', underHidden.id, [[100, 1]]);
    await product('no-variant', sticks.id, []);
  }

  it('lists only visible products, newest first, with page numbers', async () => {
    const res = await get('').expect(200);

    expect(res.body.data.map((p: { slug: string }) => p.slug)).toEqual([
      'amber',
      'quartz',
      'sage',
      'rose',
    ]);
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });
    expect(res.body.data[3]).toEqual({
      id: expect.any(String),
      slug: 'rose',
      title: 'Rose Incense',
      brand: { name: 'Satya', slug: 'satya' },
      category: { name: 'sticks', slug: 'sticks' },
      image: null,
      priceFromCents: 500,
      compareAtFromCents: null,
      currency: 'EUR',
      inStock: true,
      rating: { average: null, count: 0 },
    });
    // An inactive brand is not shown.
    expect(res.body.data[0].brand).toBeNull();
  });

  it('pages through the results', async () => {
    const res = await get('?limit=3&page=2').expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({
      page: 2,
      limit: 3,
      total: 4,
      totalPages: 2,
    });
    expect(await slugs('?page=9')).toEqual([]);
  });

  it('sorts by cheapest price and by title', async () => {
    expect(await slugs('?sort=price')).toEqual([
      'rose',
      'amber',
      'sage',
      'quartz',
    ]);
    expect(await slugs('?sort=-price')).toEqual([
      'quartz',
      'sage',
      'amber',
      'rose',
    ]);
    // Case does not matter.
    expect(await slugs('?sort=title')).toEqual([
      'amber',
      'quartz',
      'rose',
      'sage',
    ]);
  });

  it('includes child categories and hides inactive branches', async () => {
    expect(await slugs('?category=incense')).toEqual(['sage', 'rose']);
    expect(await slugs('?category=sticks')).toEqual(['rose']);
    expect(await slugs('?category=hidden')).toEqual([]);
    expect(await slugs('?category=under-hidden')).toEqual([]);
    expect(await slugs('?category=unknown')).toEqual([]);
  });

  it('filters by one or several brands', async () => {
    expect(await slugs('?brand=satya')).toEqual(['sage', 'rose']);
    expect(await slugs('?brand=satya&brand=stone')).toEqual([
      'quartz',
      'sage',
      'rose',
    ]);
    expect(await slugs('?brand=retired')).toEqual([]);
  });

  it('applies the variant filters to one and the same variant', async () => {
    expect(await slugs('?minPrice=800&maxPrice=1600')).toEqual([
      'quartz',
      'sage',
    ]);
    expect(await slugs('?inStock=true')).toEqual(['amber', 'sage', 'rose']);
    // Rose has a cheap variant (sold out) and a stocked one (expensive).
    expect(await slugs('?inStock=true&maxPrice=600')).toEqual([]);
    expect(await slugs('?onSale=true')).toEqual(['sage']);
  });

  it('filters by the flags', async () => {
    expect(await slugs('?isFeatured=true')).toEqual(['rose']);
    expect(await slugs('?isNew=true')).toEqual(['sage']);
    expect(await slugs('?isNew=false')).toEqual(['amber', 'quartz', 'rose']);
  });

  it('searches title and description, taking wildcards literally', async () => {
    expect(await slugs('?search=SAGE')).toEqual(['sage']);
    expect(await slugs('?search=crystal')).toEqual(['quartz']);
    expect(await slugs('?search=100%25')).toEqual(['quartz']);
    expect(await slugs('?search=_')).toEqual([]);
    expect(await slugs(`?search=${encodeURIComponent("' OR 1=1 --")}`)).toEqual(
      [],
    );
  });

  it.each([
    '?page=0',
    '?limit=101',
    '?sort=-popularity',
    '?inStock=yes',
    '?minPrice=1.5',
    '?brand=Not%20A%20Slug',
    '?search=%00',
    '?unknown=1',
  ])('rejects %s with 422', async (query) => {
    const res = await get(query).expect(422);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('shows one product with its variants and capped stock', async () => {
    const res = await get('/rose').expect(200);

    expect(res.body.data).toMatchObject({
      slug: 'rose',
      priceFromCents: 500,
      images: [],
    });
    expect(
      res.body.data.variants.map((v: { stock: number; inStock: boolean }) => [
        v.stock,
        v.inStock,
      ]),
    ).toEqual([
      [0, false],
      [10, true],
    ]);
  });

  it.each(['draft', 'archived', 'in-hidden', 'no-variant', 'unknown'])(
    'answers 404 for %s',
    async (slug) => {
      await get(`/${slug}`).expect(404);
    },
  );
});
