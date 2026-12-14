import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { MAX_STOCK } from '../src/modules/inventory/inventory-rules';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: any;
  meta?: { page: number; limit: number; total: number; totalPages: number };
  details?: { field: string; message: string }[];
}

const MISSING = '00000000-0000-4000-8000-000000000000';

// Real PostgreSQL: the atomic UPDATE, the CHECK and the raw list query are the
// point.
describe('Inventory (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, string>;
  let categoryId: string;

  function call(method: 'get' | 'post', path: string, role: Role = 'ADMIN') {
    return request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${tokens[role]}`);
  }

  function body(res: { body: unknown }): Body {
    return res.body as Body;
  }

  /** A product with one variant per entry, made straight in the database. */
  async function product(
    slug: string,
    variants: {
      stock?: number;
      lowStockAt?: number;
      isActive?: boolean;
      title?: string;
    }[] = [{}],
    title = slug,
  ) {
    return prisma.product.create({
      data: {
        title,
        slug,
        categoryId,
        variants: {
          create: variants.map((v, i) => ({
            sku: `${slug}-${i + 1}`.toUpperCase(),
            title: v.title ?? 'Default',
            priceCents: 500,
            stock: v.stock ?? 0,
            lowStockAt: v.lowStockAt ?? 5,
            isActive: v.isActive ?? true,
            position: i,
          })),
        },
      },
      include: { variants: { orderBy: { position: 'asc' } } },
    });
  }

  async function stockOf(variantId: string): Promise<number> {
    return (
      await prisma.productVariant.findUniqueOrThrow({
        where: { id: variantId },
      })
    ).stock;
  }

  /** The sum of all movements of a variant: it must always equal its stock. */
  async function movementSum(variantId: string): Promise<number> {
    const rows = await prisma.stockMovement.findMany({ where: { variantId } });
    return rows.reduce((sum, row) => sum + row.quantity, 0);
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN'] as const) {
      const email = `${role.toLowerCase()}@example.com`;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email,
          password: 'Sup3r-secret-pass',
          firstName: role,
          lastName: 'User',
        })
        .expect(201);
      tokens[role] = (
        res.body as { data: { accessToken: string } }
      ).data.accessToken;
      userIds[role] = (
        await prisma.user.update({ where: { email }, data: { role } })
      ).id;
    }
  });

  afterAll(async () => {
    await app.close();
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
  });

  describe('access', () => {
    it('is for staff only', async () => {
      const p = await product('sage', [{ stock: 5 }]);
      const v = p.variants[0]!;
      const adjust = { variantId: v.id, quantity: 1, type: 'PURCHASE' };

      await request(app.getHttpServer())
        .get('/api/v1/admin/inventory')
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/admin/inventory/adjust')
        .send(adjust)
        .expect(401);
      for (const [method, path] of [
        ['get', '/admin/inventory'],
        ['get', `/admin/inventory/${v.id}/movements`],
      ] as const) {
        await call(method, path, 'CUSTOMER').expect(403);
        await call(method, path, 'MANAGER').expect(200);
      }
      await call('post', '/admin/inventory/adjust', 'CUSTOMER')
        .send(adjust)
        .expect(403);
      await call('post', '/admin/inventory/adjust', 'MANAGER')
        .send(adjust)
        .expect(201);
      expect(await stockOf(v.id)).toBe(6);
    });
  });

  describe('adjust', () => {
    it('removes stock with a reason and records who did it', async () => {
      const p = await product('sage', [{ stock: 10 }]);
      const v = p.variants[0]!;

      const res = await call('post', '/admin/inventory/adjust')
        .send({
          variantId: v.id,
          quantity: -3,
          type: 'ADJUSTMENT',
          note: '  Damaged  ',
        })
        .expect(201);

      expect(body(res).data.stock).toBe(7);
      expect(body(res).data.movement).toMatchObject({
        variantId: v.id,
        type: 'ADJUSTMENT',
        quantity: -3,
        note: 'Damaged',
        userId: userIds.ADMIN,
      });
      expect(await stockOf(v.id)).toBe(7);
      expect(await prisma.stockMovement.count()).toBe(1);
    });

    it('is an ADJUSTMENT when the type is left out', async () => {
      const v = (await product('sage', [{ stock: 1 }])).variants[0]!;
      const res = await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: 4, note: 'Found a box' })
        .expect(201);
      expect(body(res).data.movement.type).toBe('ADJUSTMENT');
      expect(body(res).data.stock).toBe(5);
    });

    it('restocks with PURCHASE and RETURN without a note', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: 20, type: 'PURCHASE' })
        .expect(201);
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: 2, type: 'RETURN' })
        .expect(201);
      expect(await stockOf(v.id)).toBe(22);
    });

    it('can take the stock down to exactly 0', async () => {
      const v = (await product('sage', [{ stock: 4 }])).variants[0]!;
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: -4, note: 'Lost' })
        .expect(201);
      expect(await stockOf(v.id)).toBe(0);
    });

    it('refuses to go below 0 and leaves stock and history untouched', async () => {
      const v = (await product('sage', [{ stock: 2 }])).variants[0]!;

      const res = await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: -3, note: 'Lost' })
        .expect(422);

      expect(body(res).details?.[0]).toMatchObject({ field: 'quantity' });
      expect(body(res).details?.[0]?.message).toMatch(/Only 2 in stock/);
      expect(await stockOf(v.id)).toBe(2);
      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('refuses to go above the limit', async () => {
      const v = (await product('sage', [{ stock: MAX_STOCK - 1 }]))
        .variants[0]!;
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: 2, type: 'PURCHASE' })
        .expect(422);
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: v.id, quantity: 1, type: 'PURCHASE' })
        .expect(201);
      expect(await stockOf(v.id)).toBe(MAX_STOCK);
    });

    it('404s for a variant that does not exist', async () => {
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: MISSING, quantity: 1, type: 'PURCHASE' })
        .expect(404);
    });

    it('rejects a body that is not valid, and writes nothing', async () => {
      const v = (await product('sage', [{ stock: 5 }])).variants[0]!;
      const field = async (payload: Record<string, unknown>) => {
        const res = await call('post', '/admin/inventory/adjust')
          .send(payload)
          .expect(422);
        return body(res).details?.map((d) => d.field);
      };
      const base = { variantId: v.id, quantity: 1, type: 'PURCHASE' };

      expect(await field({})).toEqual(
        expect.arrayContaining(['variantId', 'quantity']),
      );
      expect(await field({ ...base, variantId: 'nope' })).toContain(
        'variantId',
      );
      expect(await field({ ...base, quantity: 0 })).toContain('quantity');
      expect(await field({ ...base, quantity: 1.5 })).toContain('quantity');
      expect(await field({ ...base, quantity: '3' })).toContain('quantity');
      expect(await field({ ...base, quantity: MAX_STOCK + 1 })).toContain(
        'quantity',
      );
      expect(await field({ ...base, quantity: -1 })).toContain('quantity');
      expect(await field({ ...base, type: 'ADJUSTMENT' })).toContain('note');
      expect(await field({ ...base, note: 'x'.repeat(201) })).toContain('note');
      expect(await field({ ...base, extra: true })).toBeDefined();

      expect(await stockOf(v.id)).toBe(5);
      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('does not let staff write the types that belong to orders', async () => {
      const v = (await product('sage', [{ stock: 5 }])).variants[0]!;
      for (const type of ['SALE', 'RESERVATION_RELEASE', 'RETURNED', null]) {
        const res = await call('post', '/admin/inventory/adjust')
          .send({ variantId: v.id, quantity: 1, type, note: 'x' })
          .expect(422);
        expect(body(res).details?.map((d) => d.field)).toContain('type');
      }
      expect(await stockOf(v.id)).toBe(5);
      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('works on an inactive variant and on an archived product', async () => {
      const p = await product('old', [{ stock: 3, isActive: false }]);
      await prisma.product.update({
        where: { id: p.id },
        data: { status: 'ARCHIVED' },
      });
      await call('post', '/admin/inventory/adjust')
        .send({ variantId: p.variants[0]!.id, quantity: 2, type: 'RETURN' })
        .expect(201);
      expect(await stockOf(p.variants[0]!.id)).toBe(5);
    });

    it('never takes stock below 0 when removals arrive at the same time', async () => {
      const v = (await product('sage', [{ stock: 5 }])).variants[0]!;

      const results = await Promise.all(
        Array.from({ length: 12 }, () =>
          call('post', '/admin/inventory/adjust').send({
            variantId: v.id,
            quantity: -1,
            note: 'Sold at the market',
          }),
        ),
      );

      expect(results.filter((r) => r.status === 201)).toHaveLength(5);
      expect(results.filter((r) => r.status === 422)).toHaveLength(7);
      expect(await stockOf(v.id)).toBe(0);
      expect(await prisma.stockMovement.count()).toBe(5);
    });

    it('keeps the stock equal to the sum of its movements', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      // The variant starts at 0 with no movement, so the sum starts at 0 too.
      const changes = [10, -3, 5, -7, 2, -1, 20, -9];

      await Promise.all(
        changes.map((quantity) =>
          call('post', '/admin/inventory/adjust').send({
            variantId: v.id,
            quantity,
            type: quantity > 0 ? 'PURCHASE' : 'ADJUSTMENT',
            note: 'batch',
          }),
        ),
      );

      const stock = await stockOf(v.id);
      expect(stock).toBe(await movementSum(v.id));
      expect(stock).toBeGreaterThanOrEqual(0);
    });
  });

  describe('list', () => {
    async function seed() {
      const sage = await product(
        'sage',
        [
          { stock: 2, lowStockAt: 5, title: '50 g' },
          { stock: 30, lowStockAt: 5, title: '100 g' },
        ],
        'White Sage',
      );
      const cedar = await product(
        'cedar',
        [{ stock: 5, lowStockAt: 5 }],
        'Cedar',
      );
      const oud = await product(
        'oud',
        [{ stock: 0, lowStockAt: 5, isActive: false }],
        'Oud',
      );
      return { sage, cedar, oud };
    }

    const skus = (res: { body: unknown }) =>
      body(res).data.map((row: { sku: string }) => row.sku);

    it('lists every variant, lowest stock first, with its product', async () => {
      await seed();
      const res = await call('get', '/admin/inventory').expect(200);

      expect(skus(res)).toEqual(['OUD-1', 'SAGE-1', 'CEDAR-1', 'SAGE-2']);
      expect(body(res).data[1]).toMatchObject({
        sku: 'SAGE-1',
        variantTitle: '50 g',
        productTitle: 'White Sage',
        productStatus: 'DRAFT',
        stock: 2,
        lowStockAt: 5,
        isActive: true,
        lowStock: true,
      });
      expect(body(res).meta).toMatchObject({ page: 1, limit: 20, total: 4 });
    });

    it('lowStock=true shows active variants at or below their level', async () => {
      await seed();
      const res = await call('get', '/admin/inventory?lowStock=true').expect(
        200,
      );
      // Exactly at the level counts; an inactive variant does not.
      expect(skus(res)).toEqual(['SAGE-1', 'CEDAR-1']);
      expect(body(res).meta?.total).toBe(2);
    });

    it('lowStock=false shows the others', async () => {
      await seed();
      const res = await call('get', '/admin/inventory?lowStock=false').expect(
        200,
      );
      expect(skus(res)).toEqual(['OUD-1', 'SAGE-2']);
    });

    it('searches the SKU, the variant title and the product title', async () => {
      await seed();
      expect(skus(await call('get', '/admin/inventory?search=cedar'))).toEqual([
        'CEDAR-1',
      ]);
      expect(skus(await call('get', '/admin/inventory?search=white'))).toEqual([
        'SAGE-1',
        'SAGE-2',
      ]);
      expect(skus(await call('get', '/admin/inventory?search=100 g'))).toEqual([
        'SAGE-2',
      ]);
      expect(skus(await call('get', '/admin/inventory?search=sage-2'))).toEqual(
        ['SAGE-2'],
      );
    });

    it('treats % and _ in a search as plain text', async () => {
      await seed();
      for (const search of ['%', '_', '%25%25']) {
        const res = await call(
          'get',
          `/admin/inventory?search=${search}`,
        ).expect(200);
        expect(body(res).data).toEqual([]);
      }
    });

    it('filters by product', async () => {
      const { sage } = await seed();
      const res = await call(
        'get',
        `/admin/inventory?productId=${sage.id}`,
      ).expect(200);
      expect(skus(res)).toEqual(['SAGE-1', 'SAGE-2']);
    });

    it('paginates without repeating or losing a row', async () => {
      await seed();
      const first = await call('get', '/admin/inventory?limit=3&page=1').expect(
        200,
      );
      const second = await call(
        'get',
        '/admin/inventory?limit=3&page=2',
      ).expect(200);
      expect(body(first).meta).toMatchObject({ total: 4, totalPages: 2 });
      expect([...skus(first), ...skus(second)]).toEqual([
        'OUD-1',
        'SAGE-1',
        'CEDAR-1',
        'SAGE-2',
      ]);
    });

    it('rejects bad filters', async () => {
      await call('get', '/admin/inventory?lowStock=yes').expect(422);
      await call('get', '/admin/inventory?productId=nope').expect(422);
      await call('get', '/admin/inventory?limit=0').expect(422);
    });

    it('shows a change made by adjust', async () => {
      const { sage } = await seed();
      await call('post', '/admin/inventory/adjust')
        .send({
          variantId: sage.variants[0]!.id,
          quantity: 10,
          type: 'PURCHASE',
        })
        .expect(201);
      const res = await call('get', '/admin/inventory?lowStock=true').expect(
        200,
      );
      expect(skus(res)).toEqual(['CEDAR-1']);
    });
  });

  describe('movements', () => {
    it('lists the history newest first with who made each change', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      await call('post', '/admin/inventory/adjust', 'ADMIN').send({
        variantId: v.id,
        quantity: 10,
        type: 'PURCHASE',
        note: 'First delivery',
      });
      await call('post', '/admin/inventory/adjust', 'MANAGER').send({
        variantId: v.id,
        quantity: -2,
        note: 'Damaged',
      });

      const res = await call(
        'get',
        `/admin/inventory/${v.id}/movements`,
      ).expect(200);

      expect(body(res).data).toHaveLength(2);
      expect(body(res).data[0]).toMatchObject({
        type: 'ADJUSTMENT',
        quantity: -2,
        note: 'Damaged',
        user: { id: userIds.MANAGER, firstName: 'MANAGER' },
      });
      expect(body(res).data[1]).toMatchObject({
        type: 'PURCHASE',
        quantity: 10,
        user: { id: userIds.ADMIN },
      });
      expect(body(res).meta?.total).toBe(2);
    });

    it('does not show the password or the email of the staff member', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      await call('post', '/admin/inventory/adjust').send({
        variantId: v.id,
        quantity: 1,
        type: 'PURCHASE',
      });
      const res = await call(
        'get',
        `/admin/inventory/${v.id}/movements`,
      ).expect(200);
      expect(Object.keys(body(res).data[0].user).sort()).toEqual([
        'firstName',
        'id',
        'lastName',
      ]);
    });

    it('shows the opening stock written when the variant was created', async () => {
      const created = await call('post', '/admin/products')
        .send({
          title: 'Palo Santo',
          categoryId,
          variant: { sku: 'palo-1', priceCents: 700, stock: 12 },
        })
        .expect(201);
      const variantId = body(created).data.variants[0].id as string;
      const res = await call(
        'get',
        `/admin/inventory/${variantId}/movements`,
      ).expect(200);
      expect(body(res).data).toHaveLength(1);
      expect(body(res).data[0]).toMatchObject({
        type: 'PURCHASE',
        quantity: 12,
        note: 'Opening stock',
      });
    });

    it('paginates', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      for (let i = 0; i < 5; i++) {
        await call('post', '/admin/inventory/adjust').send({
          variantId: v.id,
          quantity: 1,
          type: 'PURCHASE',
        });
      }
      const page1 = await call(
        'get',
        `/admin/inventory/${v.id}/movements?limit=2&page=1`,
      );
      const page3 = await call(
        'get',
        `/admin/inventory/${v.id}/movements?limit=2&page=3`,
      );
      expect(body(page1).data).toHaveLength(2);
      expect(body(page3).data).toHaveLength(1);
      expect(body(page3).meta).toMatchObject({ total: 5, totalPages: 3 });
    });

    it('is empty for a variant without history, and 404 for an unknown one', async () => {
      const v = (await product('sage', [{ stock: 0 }])).variants[0]!;
      const res = await call(
        'get',
        `/admin/inventory/${v.id}/movements`,
      ).expect(200);
      expect(body(res).data).toEqual([]);
      await call('get', `/admin/inventory/${MISSING}/movements`).expect(404);
      await call('get', '/admin/inventory/not-a-uuid/movements').expect(400);
    });
  });

  it('protects a variant with history from deletion (the point of the audit trail)', async () => {
    const p = await product('sage', [{ stock: 0 }, { stock: 0 }]);
    const v = p.variants[0]!;
    await call('post', '/admin/inventory/adjust').send({
      variantId: v.id,
      quantity: 5,
      type: 'PURCHASE',
    });
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/variants/${v.id}`)
      .set('Authorization', `Bearer ${tokens.ADMIN}`)
      .expect(409);
  });
});
