import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { MAX_WISHLIST_ITEMS } from '../src/modules/wishlist/wishlist.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Entry {
  id: string;
  title: string;
  priceFromCents: number;
  addedAt: string;
}
interface Body {
  data: Entry[];
  error?: string;
}

const MISSING = '00000000-0000-4000-8000-000000000000';

// Real PostgreSQL: the user lock that keeps the limit and the visibility rules
// that reuse the public catalog are the point.
describe('Wishlist (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let categoryId: string;
  let n = 0;
  const tokens = {} as Record<'anna' | 'ben', string>;
  const ids = {} as Record<'anna' | 'ben', string>;

  const http = () => request(app.getHttpServer());
  const body = (res: { body: unknown }) => res.body as Body;

  function call(
    method: 'get' | 'put' | 'delete',
    path: string,
    who: 'anna' | 'ben' | null = 'anna',
  ) {
    const req = http()[method](`/api/v1${path}`);
    if (who) req.set('Authorization', `Bearer ${tokens[who]}`);
    return req;
  }

  const list = async (who: 'anna' | 'ben' = 'anna') =>
    body(await call('get', '/wishlist', who).expect(200)).data;

  /** A published product with one active variant, unless told otherwise. */
  async function product(
    options: {
      status?: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
      active?: boolean;
      categoryId?: string;
      priceCents?: number;
    } = {},
  ) {
    n += 1;
    return prisma.product.create({
      data: {
        title: `Wish ${n}`,
        slug: `wish-${n}`,
        status: options.status ?? 'PUBLISHED',
        categoryId: options.categoryId ?? categoryId,
        variants: {
          create: [
            {
              sku: `WISH-${n}`,
              priceCents: options.priceCents ?? 700,
              stock: 3,
              isActive: options.active ?? true,
            },
          ],
        },
      },
    });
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

    for (const name of ['anna', 'ben'] as const) {
      const email = `${name}@example.com`;
      const res = await http()
        .post('/api/v1/auth/register')
        .send({
          email,
          password: 'Sup3r-secret-pass',
          firstName: name,
          lastName: 'User',
        })
        .expect(201);
      tokens[name] = (
        res.body as { data: { accessToken: string } }
      ).data.accessToken;
      ids[name] = (
        await prisma.user.findUniqueOrThrow({ where: { email } })
      ).id;
    }
    categoryId = (
      await prisma.category.create({
        data: { name: 'Wish category', slug: 'wish-category' },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  afterEach(async () => {
    await prisma.wishlistItem.deleteMany();
  });

  it('is only for a logged-in user', async () => {
    const p = await product();
    await call('get', '/wishlist', null).expect(401);
    await call('put', `/wishlist/${p.id}`, null).expect(401);
    await call('delete', `/wishlist/${p.id}`, null).expect(401);
    // A guest token does not make a guest a user.
    await http()
      .get('/api/v1/wishlist')
      .set('X-Cart-Token', `g_${'a'.repeat(43)}`)
      .expect(401);
  });

  it('saves a product and lists it with the shop fields', async () => {
    const p = await product({ priceCents: 1250 });
    expect(await list()).toEqual([]);

    const put = await call('put', `/wishlist/${p.id}`).expect(204);
    expect(put.body).toEqual({});
    const items = await list();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: p.id,
      title: p.title,
      priceFromCents: 1250,
    });
    expect(new Date(items[0]!.addedAt).getTime()).not.toBeNaN();
  });

  it('lists the newest first and saves the same product only once', async () => {
    const a = await product();
    const b = await product();
    const c = await product();
    for (const p of [a, b, c]) {
      await call('put', `/wishlist/${p.id}`).expect(204);
      await new Promise((r) => setTimeout(r, 5));
    }
    await call('put', `/wishlist/${a.id}`).expect(204);
    await call('put', `/wishlist/${a.id}`).expect(204);

    expect((await list()).map((i) => i.id)).toEqual([c.id, b.id, a.id]);
    expect(
      await prisma.wishlistItem.count({ where: { userId: ids.anna } }),
    ).toBe(3);
  });

  it('keeps each customer to their own list', async () => {
    const p = await product();
    await call('put', `/wishlist/${p.id}`, 'anna').expect(204);
    expect(await list('ben')).toEqual([]);

    await call('put', `/wishlist/${p.id}`, 'ben').expect(204);
    await call('delete', `/wishlist/${p.id}`, 'ben').expect(204);
    expect((await list('anna')).map((i) => i.id)).toEqual([p.id]);
    expect(await list('ben')).toEqual([]);
  });

  it('removes a product, and removing it again is not an error', async () => {
    const p = await product();
    await call('put', `/wishlist/${p.id}`).expect(204);
    await call('delete', `/wishlist/${p.id}`).expect(204);
    await call('delete', `/wishlist/${p.id}`).expect(204);
    await call('delete', `/wishlist/${MISSING}`).expect(204);
    expect(await list()).toEqual([]);
  });

  it('refuses a product a visitor cannot see', async () => {
    const hiddenCategory = await prisma.category.create({
      data: { name: 'Hidden', slug: 'wish-hidden', isActive: false },
    });
    const hidden = [
      await product({ status: 'DRAFT' }),
      await product({ status: 'ARCHIVED' }),
      await product({ active: false }),
      await product({ categoryId: hiddenCategory.id }),
    ];
    for (const p of hidden) {
      await call('put', `/wishlist/${p.id}`).expect(404);
    }
    await call('put', `/wishlist/${MISSING}`).expect(404);
    await call('put', '/wishlist/not-a-uuid').expect(400);
    await call('delete', '/wishlist/not-a-uuid').expect(400);
    expect(await prisma.wishlistItem.count()).toBe(0);
  });

  it('keeps a product that is hidden later, and shows it again when it is back', async () => {
    const keep = await product();
    const fade = await product();
    await call('put', `/wishlist/${keep.id}`).expect(204);
    await call('put', `/wishlist/${fade.id}`).expect(204);

    await prisma.product.update({
      where: { id: fade.id },
      data: { status: 'DRAFT' },
    });
    expect((await list()).map((i) => i.id)).toEqual([keep.id]);
    expect(
      await prisma.wishlistItem.count({ where: { userId: ids.anna } }),
    ).toBe(2);

    await prisma.product.update({
      where: { id: fade.id },
      data: { status: 'PUBLISHED' },
    });
    expect(await list()).toHaveLength(2);

    // It can also be removed while it is hidden.
    await prisma.product.update({
      where: { id: fade.id },
      data: { status: 'DRAFT' },
    });
    await call('delete', `/wishlist/${fade.id}`).expect(204);
    expect(
      await prisma.wishlistItem.count({ where: { userId: ids.anna } }),
    ).toBe(1);
  });

  describe('the limit', () => {
    /** Fills the wishlist of Anna up to `count` products, straight in the database. */
    async function fill(count: number) {
      const first = await product();
      const rows = Array.from({ length: count - 1 }, (_, i) => ({
        title: `Bulk ${n}-${i}`,
        slug: `bulk-${n}-${i}`,
        status: 'PUBLISHED' as const,
        categoryId,
      }));
      await prisma.product.createMany({ data: rows });
      const bulk = await prisma.product.findMany({
        where: { slug: { startsWith: `bulk-${n}-` } },
        select: { id: true },
      });
      await prisma.wishlistItem.createMany({
        data: [first.id, ...bulk.map((b) => b.id)].map((productId) => ({
          userId: ids.anna,
          productId,
        })),
      });
      return first;
    }

    it(`holds at most ${MAX_WISHLIST_ITEMS} products`, async () => {
      const saved = await fill(MAX_WISHLIST_ITEMS);
      const extra = await product();

      // A product that is already saved is still fine.
      await call('put', `/wishlist/${saved.id}`).expect(204);
      const res = await call('put', `/wishlist/${extra.id}`).expect(409);
      expect(body(res).error).toBe('WISHLIST_LIMIT_REACHED');

      await call('delete', `/wishlist/${saved.id}`).expect(204);
      await call('put', `/wishlist/${extra.id}`).expect(204);
    });

    it('is not passed by adds that come together', async () => {
      await fill(MAX_WISHLIST_ITEMS - 1);
      const extra = await Promise.all(
        Array.from({ length: 5 }, () => product()),
      );
      const statuses = await Promise.all(
        extra.map((p) =>
          call('put', `/wishlist/${p.id}`).then((res) => res.status),
        ),
      );
      expect(statuses.filter((s) => s === 204)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(4);
      expect(
        await prisma.wishlistItem.count({ where: { userId: ids.anna } }),
      ).toBe(MAX_WISHLIST_ITEMS);
    });
  });
});
