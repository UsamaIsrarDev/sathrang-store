import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: Record<string, any>;
  meta?: Record<string, number>;
  details?: { field: string; message: string }[];
}

// Real PostgreSQL: the transaction, the foreign keys and the search are the point.
describe('Catalog admin: products (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;
  let categoryId: string;
  let brandId: string;
  let adminId: string;

  async function createApp(): Promise<INestApplication<App>> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    const created = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(created);
    await created.init();
    return created;
  }

  function call(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    role: Role = 'ADMIN',
  ) {
    return request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${tokens[role]}`);
  }

  function body(res: { body: unknown }): Body {
    return res.body as Body;
  }

  function newProduct(overrides: Record<string, unknown> = {}) {
    return {
      title: 'White Sage Bundle',
      categoryId,
      variant: { sku: 'sage-50', priceCents: 590, stock: 10 },
      ...overrides,
    };
  }

  async function create(overrides: Record<string, unknown> = {}) {
    const res = await call('post', '/admin/products')
      .send(newProduct(overrides))
      .expect(201);
    return body(res).data;
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const setup = await createApp();
    for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN'] as const) {
      const email = `${role.toLowerCase()}@example.com`;
      const res = await request(setup.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email,
          password: 'Sup3r-secret-pass',
          firstName: 'Test',
          lastName: 'User',
        })
        .expect(201);
      tokens[role] = (
        res.body as { data: { accessToken: string } }
      ).data.accessToken;
      // The guard reads the role from the database on every request.
      const user = await prisma.user.update({
        where: { email },
        data: { role },
      });
      if (role === 'ADMIN') adminId = user.id;
    }
    await setup.close();
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    // History is never deleted with a variant, so it goes first.
    await prisma.stockMovement.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.brand.deleteMany();
    categoryId = (
      await prisma.category.create({
        data: { name: 'Incense', slug: 'incense' },
      })
    ).id;
    brandId = (
      await prisma.brand.create({ data: { name: 'Stone', slug: 'stone' } })
    ).id;
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('access', () => {
    it('is for staff only', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/products')
        .expect(401);
      await call('get', '/admin/products', 'CUSTOMER').expect(403);
      await call('get', '/admin/products', 'MANAGER').expect(200);
      await call('get', '/admin/products', 'ADMIN').expect(200);
    });
  });

  describe('create', () => {
    it('creates a draft with its first variant and sets defaults', async () => {
      const product = await create({ brandId, origin: 'California' });

      expect(product).toMatchObject({
        title: 'White Sage Bundle',
        slug: 'white-sage-bundle',
        status: 'DRAFT',
        origin: 'California',
        isFeatured: false,
        brand: { id: brandId },
        category: { id: categoryId },
      });
      expect(product['variants']).toHaveLength(1);
      expect(product['variants'][0]).toMatchObject({
        // Stored uppercase, so the same SKU cannot exist in two spellings.
        sku: 'SAGE-50',
        title: 'Default',
        priceCents: 590,
        compareAtCents: null,
        currency: 'EUR',
        stock: 10,
        lowStockAt: 5,
        isActive: true,
      });
    });

    it('records opening stock as a PURCHASE movement by the staff member', async () => {
      const product = await create();

      const movements = await prisma.stockMovement.findMany();
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        variantId: product['variants'][0].id,
        type: 'PURCHASE',
        quantity: 10,
        userId: adminId,
      });
    });

    it('records no movement when there is no stock', async () => {
      await create({ variant: { sku: 'EMPTY-1', priceCents: 100 } });

      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('keeps variant options and a sale price', async () => {
      const product = await create({
        variant: {
          sku: 'ROSE-50',
          title: '50 g',
          options: { size: '50g', scent: 'Rose' },
          priceCents: 590,
          compareAtCents: 790,
          weightGrams: 50,
        },
      });

      expect(product['variants'][0]).toMatchObject({
        title: '50 g',
        options: { size: '50g', scent: 'Rose' },
        compareAtCents: 790,
        weightGrams: 50,
      });
    });

    it('uses the slug that was sent', async () => {
      const product = await create({ slug: 'my-sage' });

      expect(product['slug']).toBe('my-sage');
    });

    it('is a 409 for a taken slug and leaves nothing behind', async () => {
      await create();

      const res = await call('post', '/admin/products')
        .send(newProduct({ variant: { sku: 'OTHER-1', priceCents: 100 } }))
        .expect(409);

      expect(body(res).data).toBeUndefined();
      expect(await prisma.product.count()).toBe(1);
      expect(await prisma.productVariant.count()).toBe(1);
    });

    it('is a 409 for a taken SKU, in any spelling, and leaves no product', async () => {
      await create();

      await call('post', '/admin/products')
        .send(
          newProduct({
            title: 'Another',
            variant: { sku: 'Sage-50', priceCents: 100 },
          }),
        )
        .expect(409);

      expect(await prisma.product.count()).toBe(1);
    });

    it('is a 422 for a category or brand that does not exist', async () => {
      const missing = '00000000-0000-4000-8000-000000000000';

      const category = await call('post', '/admin/products')
        .send(newProduct({ categoryId: missing }))
        .expect(422);
      expect(body(category).details?.[0]?.field).toBe('categoryId');

      const brand = await call('post', '/admin/products')
        .send(newProduct({ brandId: missing }))
        .expect(422);
      expect(body(brand).details?.[0]?.field).toBe('brandId');
      expect(await prisma.product.count()).toBe(0);
    });

    it('is a 422 when the original price is not higher than the price', async () => {
      const res = await call('post', '/admin/products')
        .send(
          newProduct({
            variant: { sku: 'SALE-1', priceCents: 500, compareAtCents: 500 },
          }),
        )
        .expect(422);

      expect(body(res).details?.[0]?.field).toBe('variant.compareAtCents');
    });

    it('is a 422 to publish a product whose only variant is inactive', async () => {
      const res = await call('post', '/admin/products')
        .send(
          newProduct({
            status: 'PUBLISHED',
            variant: { sku: 'OFF-1', priceCents: 100, isActive: false },
          }),
        )
        .expect(422);

      expect(body(res).details?.[0]?.field).toBe('status');
      expect(await prisma.product.count()).toBe(0);
    });

    it('names the broken field inside the variant', async () => {
      const res = await call('post', '/admin/products')
        .send(newProduct({ variant: { sku: 'bad sku!', priceCents: -1 } }))
        .expect(422);

      const fields = (body(res).details ?? []).map((d) => d.field);
      expect(fields).toEqual(
        expect.arrayContaining(['variant.sku', 'variant.priceCents']),
      );
    });

    it('is a 422 without a variant, with an unknown field or a bad status', async () => {
      const { variant: _variant, ...withoutVariant } = newProduct();
      await call('post', '/admin/products').send(withoutVariant).expect(422);
      await call('post', '/admin/products')
        .send(newProduct({ id: '00000000-0000-4000-8000-000000000000' }))
        .expect(422);
      await call('post', '/admin/products')
        .send(newProduct({ status: 'LIVE' }))
        .expect(422);
    });

    it('is a 422 for options that are not short text values', async () => {
      await call('post', '/admin/products')
        .send(
          newProduct({
            variant: { sku: 'OPT-1', priceCents: 1, options: { size: 50 } },
          }),
        )
        .expect(422);
    });
  });

  describe('list', () => {
    async function seed() {
      await create({
        title: 'Sage Bundle',
        status: 'PUBLISHED',
        brandId,
        variant: { sku: 'SAGE-1', priceCents: 900, stock: 2 },
      });
      await create({
        title: 'Palo Santo',
        variant: { sku: 'PALO-1', priceCents: 500, stock: 50 },
      });
      await create({
        title: 'Old Resin',
        status: 'ARCHIVED',
        variant: { sku: 'RESIN-1', priceCents: 700, stock: 0 },
      });
    }

    it('lists every status, newest first, with a summary per product', async () => {
      await seed();

      const res = await call('get', '/admin/products').expect(200);

      const items = body(res).data as unknown as Record<string, any>[];
      expect(items.map((p) => p['title'])).toEqual([
        'Old Resin',
        'Palo Santo',
        'Sage Bundle',
      ]);
      expect(body(res).meta).toEqual({
        page: 1,
        limit: 20,
        total: 3,
        totalPages: 1,
      });
      expect(items[2]).toMatchObject({
        status: 'PUBLISHED',
        brand: { name: 'Stone' },
        category: { name: 'Incense' },
        variantCount: 1,
        totalStock: 2,
        priceFromCents: 900,
        // 2 left and the level is 5.
        lowStock: true,
      });
      expect(items[1]).toMatchObject({ totalStock: 50, lowStock: false });
    });

    it('filters by status, category and brand', async () => {
      await seed();
      const other = await prisma.category.create({
        data: { name: 'Candles', slug: 'candles' },
      });
      await create({
        title: 'Soy Candle',
        categoryId: other.id,
        variant: { sku: 'CANDLE-1', priceCents: 1500 },
      });

      const titles = async (query: string) =>
        (
          body(await call('get', `/admin/products?${query}`).expect(200))
            .data as unknown as { title: string }[]
        ).map((p) => p.title);

      expect(await titles('status=DRAFT')).toEqual([
        'Soy Candle',
        'Palo Santo',
      ]);
      expect(await titles('status=ARCHIVED')).toEqual(['Old Resin']);
      expect(await titles(`categoryId=${other.id}`)).toEqual(['Soy Candle']);
      expect(await titles(`brandId=${brandId}`)).toEqual(['Sage Bundle']);
    });

    it('searches title, slug and any variant SKU, ignoring case', async () => {
      await seed();
      const titles = async (search: string) =>
        (
          body(
            await call(
              'get',
              `/admin/products?search=${encodeURIComponent(search)}`,
            ).expect(200),
          ).data as unknown as { title: string }[]
        ).map((p) => p.title);

      expect(await titles('palo')).toEqual(['Palo Santo']);
      expect(await titles('old-resin')).toEqual(['Old Resin']);
      expect(await titles('resin-1')).toEqual(['Old Resin']);
      expect(await titles('nothing')).toEqual([]);
    });

    it('treats % and _ in the search as text', async () => {
      await seed();
      await create({
        title: '100% Cotton Wick',
        variant: { sku: 'WICK-1', priceCents: 100 },
      });

      const res = await call('get', '/admin/products?search=%25').expect(200);

      expect(
        (body(res).data as unknown as { title: string }[]).map((p) => p.title),
      ).toEqual(['100% Cotton Wick']);
    });

    it('paginates', async () => {
      await seed();

      const res = await call('get', '/admin/products?page=2&limit=2').expect(
        200,
      );

      expect(
        (body(res).data as unknown as { title: string }[]).map((p) => p.title),
      ).toEqual(['Sage Bundle']);
      expect(body(res).meta).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('is a 422 for a bad filter', async () => {
      await call('get', '/admin/products?status=LIVE').expect(422);
      await call('get', '/admin/products?categoryId=nope').expect(422);
    });
  });

  describe('get', () => {
    it('returns the whole product with exact stock', async () => {
      const created = await create({ brandId });

      const res = await call('get', `/admin/products/${created['id']}`).expect(
        200,
      );

      expect(body(res).data).toMatchObject({
        id: created['id'],
        brand: { name: 'Stone' },
        category: { name: 'Incense' },
        images: [],
      });
      // Staff see the real number, not the capped one shoppers see.
      expect(body(res).data['variants'][0]['stock']).toBe(10);
    });

    it('is a 404 for an unknown id and a 400 for a malformed one', async () => {
      await call(
        'get',
        '/admin/products/00000000-0000-4000-8000-000000000000',
      ).expect(404);
      await call('get', '/admin/products/not-a-uuid').expect(400);
    });
  });

  describe('update', () => {
    it('changes only the fields that are sent', async () => {
      const created = await create({
        brandId,
        description: 'Hand-bundled.',
        origin: 'California',
      });

      const res = await call('patch', `/admin/products/${created['id']}`)
        .send({ title: 'Sage Bundle XL', isFeatured: true })
        .expect(200);

      expect(body(res).data).toMatchObject({
        title: 'Sage Bundle XL',
        isFeatured: true,
        // A new title does not break the old link.
        slug: 'white-sage-bundle',
        description: 'Hand-bundled.',
        origin: 'California',
        brand: { id: brandId },
      });
    });

    it('clears the brand, description and origin with null', async () => {
      const created = await create({
        brandId,
        description: 'Hand-bundled.',
        origin: 'California',
      });

      const res = await call('patch', `/admin/products/${created['id']}`)
        .send({ brandId: null, description: null, origin: null })
        .expect(200);

      expect(body(res).data).toMatchObject({
        brandId: null,
        brand: null,
        description: null,
        origin: null,
      });
    });

    it('moves a product to another category', async () => {
      const created = await create();
      const other = await prisma.category.create({
        data: { name: 'Candles', slug: 'candles' },
      });

      const res = await call('patch', `/admin/products/${created['id']}`)
        .send({ categoryId: other.id })
        .expect(200);

      expect(body(res).data['category']).toMatchObject({ id: other.id });
    });

    it('is a 422 for an empty body, null category or unknown category', async () => {
      const created = await create();
      const url = `/admin/products/${created['id']}`;

      await call('patch', url).send({}).expect(422);
      await call('patch', url).send({ categoryId: null }).expect(422);
      await call('patch', url)
        .send({ categoryId: '00000000-0000-4000-8000-000000000000' })
        .expect(422);
      await call('patch', url).send({ brandId: 'nope' }).expect(422);
    });

    it('is a 409 for a taken slug and a 404 for an unknown product', async () => {
      await create({ slug: 'taken' });
      const second = await create({
        title: 'Second',
        variant: { sku: 'SECOND-1', priceCents: 100 },
      });

      await call('patch', `/admin/products/${second['id']}`)
        .send({ slug: 'taken' })
        .expect(409);
      await call(
        'patch',
        '/admin/products/00000000-0000-4000-8000-000000000000',
      )
        .send({ title: 'x' })
        .expect(404);
    });

    it('publishes, shows the product in the shop, and archiving hides it again', async () => {
      const created = await create();
      const url = `/admin/products/${created['id']}`;
      const shop = () =>
        request(app.getHttpServer()).get('/api/v1/products/white-sage-bundle');

      await shop().expect(404);

      await call('patch', url).send({ status: 'PUBLISHED' }).expect(200);
      const visible = await shop().expect(200);
      expect(body(visible).data).toMatchObject({
        title: 'White Sage Bundle',
        priceFromCents: 590,
        inStock: true,
      });

      await call('patch', url).send({ status: 'ARCHIVED' }).expect(200);
      await shop().expect(404);
    });

    it('is a 422 to publish a product without an active variant', async () => {
      const created = await create({
        variant: { sku: 'OFF-1', priceCents: 100, isActive: false },
      });

      const res = await call('patch', `/admin/products/${created['id']}`)
        .send({ status: 'PUBLISHED' })
        .expect(422);

      expect(body(res).details?.[0]?.field).toBe('status');
      const stored = await prisma.product.findUnique({
        where: { id: created['id'] },
      });
      expect(stored?.status).toBe('DRAFT');
    });
  });

  describe('delete', () => {
    it('deletes a product that never held stock, with its variants', async () => {
      const created = await create({
        variant: { sku: 'EMPTY-1', priceCents: 100 },
      });

      await call('delete', `/admin/products/${created['id']}`).expect(204);

      expect(await prisma.product.count()).toBe(0);
      expect(await prisma.productVariant.count()).toBe(0);
    });

    it('is a 409 for a product with stock history, and keeps everything', async () => {
      const created = await create();

      await call('delete', `/admin/products/${created['id']}`).expect(409);

      expect(await prisma.product.count()).toBe(1);
      expect(await prisma.productVariant.count()).toBe(1);
      expect(await prisma.stockMovement.count()).toBe(1);
    });

    it('is a 404 for an unknown product', async () => {
      await call(
        'delete',
        '/admin/products/00000000-0000-4000-8000-000000000000',
      ).expect(404);
    });
  });
});
