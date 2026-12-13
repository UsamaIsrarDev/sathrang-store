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
  details?: { field: string; message: string }[];
}

const MISSING = '00000000-0000-4000-8000-000000000000';

// Real PostgreSQL: the product row lock, the foreign keys and the JSON column
// are the point.
describe('Catalog admin: variants (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;
  let categoryId: string;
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

  /** A product with one variant, made straight in the database. */
  async function product(
    options: {
      status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
      slug?: string;
      variant?: Record<string, unknown>;
    } = {},
  ) {
    const slug = options.slug ?? 'sage';
    return prisma.product.create({
      data: {
        title: slug,
        slug,
        categoryId,
        status: options.status ?? 'DRAFT',
        variants: {
          create: {
            sku: `${slug}-1`.toUpperCase(),
            priceCents: 500,
            stock: 0,
            ...options.variant,
          },
        },
      },
      include: { variants: true },
    });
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
    await prisma.stockMovement.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    categoryId = (
      await prisma.category.create({
        data: { name: 'Incense', slug: 'incense' },
      })
    ).id;
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('access', () => {
    it('is for staff only', async () => {
      const p = await product();
      const v = p.variants[0]!;
      await request(app.getHttpServer())
        .patch(`/api/v1/admin/variants/${v.id}`)
        .send({ title: 'x' })
        .expect(401);
      await call('patch', `/admin/variants/${v.id}`, 'CUSTOMER')
        .send({ title: 'x' })
        .expect(403);
      await call('patch', `/admin/variants/${v.id}`, 'MANAGER')
        .send({ title: 'x' })
        .expect(200);
    });
  });

  describe('add a variant', () => {
    it('adds a variant with defaults, uppercase SKU and options', async () => {
      const p = await product();

      const res = await call('post', `/admin/products/${p.id}/variants`)
        .send({
          sku: 'sage-100g',
          title: '100 g',
          options: { size: '100g' },
          priceCents: 990,
          compareAtCents: 1290,
          weightGrams: 100,
        })
        .expect(201);

      expect(body(res).data).toMatchObject({
        productId: p.id,
        sku: 'SAGE-100G',
        title: '100 g',
        options: { size: '100g' },
        priceCents: 990,
        compareAtCents: 1290,
        weightGrams: 100,
        stock: 0,
        lowStockAt: 5,
        isActive: true,
      });
      expect(await prisma.productVariant.count()).toBe(2);
    });

    it('records opening stock as a PURCHASE movement by the staff member', async () => {
      const p = await product();

      const res = await call('post', `/admin/products/${p.id}/variants`)
        .send({ sku: 'SAGE-2', priceCents: 100, stock: 7 })
        .expect(201);

      const movements = await prisma.stockMovement.findMany();
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        variantId: body(res).data['id'],
        type: 'PURCHASE',
        quantity: 7,
        userId: adminId,
      });
    });

    it('is a 409 for a taken SKU in any spelling and writes no movement', async () => {
      const p = await product();

      await call('post', `/admin/products/${p.id}/variants`)
        .send({ sku: 'Sage-1', priceCents: 100, stock: 5 })
        .expect(409);

      expect(await prisma.productVariant.count()).toBe(1);
      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('is a 404 for an unknown product and a 400 for a malformed id', async () => {
      await call('post', `/admin/products/${MISSING}/variants`)
        .send({ sku: 'X-1', priceCents: 100 })
        .expect(404);
      await call('post', '/admin/products/nope/variants')
        .send({ sku: 'X-1', priceCents: 100 })
        .expect(400);
    });

    it('is a 422 for a bad price, original price or unknown field', async () => {
      const p = await product();
      const url = `/admin/products/${p.id}/variants`;

      await call('post', url).send({ sku: 'X-1', priceCents: -5 }).expect(422);
      const sale = await call('post', url)
        .send({ sku: 'X-1', priceCents: 500, compareAtCents: 400 })
        .expect(422);
      expect(body(sale).details?.[0]?.field).toBe('compareAtCents');
      await call('post', url)
        .send({ sku: 'X-1', priceCents: 500, productId: MISSING })
        .expect(422);
    });
  });

  describe('update a variant', () => {
    it('changes only the fields that are sent', async () => {
      const p = await product({
        variant: { title: '50 g', compareAtCents: 700, stock: 9 },
      });
      const v = p.variants[0]!;

      const res = await call('patch', `/admin/variants/${v.id}`)
        .send({ priceCents: 450, lowStockAt: 2, position: 3 })
        .expect(200);

      expect(body(res).data).toMatchObject({
        title: '50 g',
        priceCents: 450,
        compareAtCents: 700,
        lowStockAt: 2,
        position: 3,
        stock: 9,
      });
    });

    it('renames the SKU (uppercased) and is a 409 when it is taken', async () => {
      const a = await product({ slug: 'alpha' });
      const b = await product({ slug: 'beta' });

      const ok = await call('patch', `/admin/variants/${a.variants[0]!.id}`)
        .send({ sku: 'new-sku' })
        .expect(200);
      expect(body(ok).data['sku']).toBe('NEW-SKU');

      await call('patch', `/admin/variants/${b.variants[0]!.id}`)
        .send({ sku: 'New-Sku' })
        .expect(409);
    });

    it('clears the original price and the options with null', async () => {
      const p = await product({
        variant: { compareAtCents: 700, options: { size: '50g' } },
      });

      const res = await call('patch', `/admin/variants/${p.variants[0]!.id}`)
        .send({ compareAtCents: null, options: null })
        .expect(200);

      expect(body(res).data).toMatchObject({
        compareAtCents: null,
        options: null,
      });
    });

    it('keeps a sale valid when only the price or only the original price changes', async () => {
      const p = await product({ variant: { compareAtCents: 700 } });
      const url = `/admin/variants/${p.variants[0]!.id}`;

      const raised = await call('patch', url)
        .send({ priceCents: 700 })
        .expect(422);
      expect(body(raised).details?.[0]?.field).toBe('priceCents');

      const lowered = await call('patch', url)
        .send({ compareAtCents: 500 })
        .expect(422);
      expect(body(lowered).details?.[0]?.field).toBe('compareAtCents');

      // Both together are checked against each other.
      await call('patch', url)
        .send({ priceCents: 900, compareAtCents: 1200 })
        .expect(200);
    });

    it('cannot change stock: it only moves through a stock movement', async () => {
      const p = await product({ variant: { stock: 4 } });

      await call('patch', `/admin/variants/${p.variants[0]!.id}`)
        .send({ stock: 100 })
        .expect(422);

      const stored = await prisma.productVariant.findUnique({
        where: { id: p.variants[0]!.id },
      });
      expect(stored?.stock).toBe(4);
    });

    it('is a 422 for an empty body and a 404 for an unknown variant', async () => {
      const p = await product();
      await call('patch', `/admin/variants/${p.variants[0]!.id}`)
        .send({})
        .expect(422);
      await call('patch', `/admin/variants/${MISSING}`)
        .send({ title: 'x' })
        .expect(404);
    });

    it('switches a variant off and makes the shop hide it', async () => {
      const p = await product({ status: 'PUBLISHED' });
      const extra = await prisma.productVariant.create({
        data: { productId: p.id, sku: 'SAGE-2', priceCents: 900, stock: 3 },
      });

      await call('patch', `/admin/variants/${extra.id}`)
        .send({ isActive: false })
        .expect(200);

      const shop = await request(app.getHttpServer())
        .get('/api/v1/products/sage')
        .expect(200);
      expect(body(shop).data['variants']).toHaveLength(1);
    });

    it('is a 422 to switch off the last active variant of a published product', async () => {
      const p = await product({ status: 'PUBLISHED' });

      const res = await call('patch', `/admin/variants/${p.variants[0]!.id}`)
        .send({ isActive: false })
        .expect(422);

      expect(body(res).details?.[0]?.field).toBe('isActive');
      const stored = await prisma.productVariant.findUnique({
        where: { id: p.variants[0]!.id },
      });
      expect(stored?.isActive).toBe(true);
    });

    it('allows switching off the last active variant of a draft', async () => {
      const p = await product({ status: 'DRAFT' });

      await call('patch', `/admin/variants/${p.variants[0]!.id}`)
        .send({ isActive: false })
        .expect(200);
    });
  });

  describe('delete a variant', () => {
    it('deletes a variant that never held stock', async () => {
      const p = await product();
      const extra = await prisma.productVariant.create({
        data: { productId: p.id, sku: 'SAGE-2', priceCents: 900 },
      });

      await call('delete', `/admin/variants/${extra.id}`).expect(204);

      expect(await prisma.productVariant.count()).toBe(1);
    });

    it('is a 409 for the last variant of a product', async () => {
      const p = await product();

      await call('delete', `/admin/variants/${p.variants[0]!.id}`).expect(409);

      expect(await prisma.productVariant.count()).toBe(1);
    });

    it('is a 409 for the last active variant of a published product', async () => {
      const p = await product({ status: 'PUBLISHED' });
      const off = await prisma.productVariant.create({
        data: {
          productId: p.id,
          sku: 'SAGE-2',
          priceCents: 900,
          isActive: false,
        },
      });

      await call('delete', `/admin/variants/${p.variants[0]!.id}`).expect(409);
      // The switched off one is not needed for sale and may go.
      await call('delete', `/admin/variants/${off.id}`).expect(204);
    });

    it('is a 409 for a variant with stock history, and keeps it', async () => {
      const p = await product();
      const res = await call('post', `/admin/products/${p.id}/variants`)
        .send({ sku: 'SAGE-2', priceCents: 900, stock: 5 })
        .expect(201);

      await call('delete', `/admin/variants/${body(res).data['id']}`).expect(
        409,
      );

      expect(await prisma.productVariant.count()).toBe(2);
      expect(await prisma.stockMovement.count()).toBe(1);
    });

    it('is a 404 for an unknown variant', async () => {
      await call('delete', `/admin/variants/${MISSING}`).expect(404);
    });
  });

  describe('at the same time', () => {
    it('never leaves a published product without an active variant', async () => {
      // Publishing and switching off the only variant race on the product lock:
      // one of them must lose, in whichever order the lock is granted.
      for (let round = 0; round < 8; round++) {
        await prisma.stockMovement.deleteMany();
        await prisma.product.deleteMany();
        const p = await product({ slug: `race-${round}`, status: 'DRAFT' });
        const variantId = p.variants[0]!.id;

        // The variant is active. Switching it off is allowed while the product
        // is a draft, and publishing is allowed while the variant is active.
        const [publish, switchOff] = await Promise.all([
          call('patch', `/admin/products/${p.id}`).send({
            status: 'PUBLISHED',
          }),
          call('patch', `/admin/variants/${variantId}`).send({
            isActive: false,
          }),
        ]);

        const stored = await prisma.product.findUniqueOrThrow({
          where: { id: p.id },
          include: { variants: true },
        });
        const broken =
          stored.status === 'PUBLISHED' &&
          !stored.variants.some((v) => v.isActive);
        expect(broken).toBe(false);
        // Both can only succeed if switching off came first and failed the
        // publish, or the product was published first and the switch-off failed.
        expect([200, 422]).toContain(publish.status);
        expect([200, 422]).toContain(switchOff.status);
        expect(publish.status === 200 && switchOff.status === 200).toBe(false);
      }
    });
  });
});
