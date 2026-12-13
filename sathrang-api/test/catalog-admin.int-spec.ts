import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

// Real PostgreSQL: unique values, row locks and the advisory lock are the point.
describe('Catalog admin: brands and categories (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;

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

  async function create(
    kind: 'brands' | 'categories',
    body: object,
  ): Promise<{ id: string; slug: string }> {
    const res = await call('post', `/admin/${kind}`).send(body).expect(201);
    return (res.body as { data: { id: string; slug: string } }).data;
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
      await prisma.user.update({ where: { email }, data: { role } });
    }
    await setup.close();
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.brand.deleteMany();
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
  });

  const makeProduct = (categoryId: string, brandId?: string) =>
    prisma.product.create({
      data: { title: 'P', slug: 'p', categoryId, brandId },
    });

  it.each(['/admin/brands', '/admin/categories'])(
    'keeps %s for staff only',
    async (path) => {
      await request(app.getHttpServer()).get(`/api/v1${path}`).expect(401);
      await call('get', path, 'CUSTOMER').expect(403);
      await call('post', path, 'CUSTOMER').send({ name: 'X' }).expect(403);
      await call('get', path, 'MANAGER').expect(200);
    },
  );

  describe('brands', () => {
    it('creates, lists, updates and deletes', async () => {
      const brand = await create('brands', { name: 'Stone & Sage' });
      expect(brand.slug).toBe('stone-and-sage');

      const updated = await call('patch', `/admin/brands/${brand.id}`)
        .send({ name: 'Stone', isActive: false })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        name: 'Stone',
        slug: 'stone-and-sage',
        isActive: false,
        productCount: 0,
      });

      const list = await call('get', '/admin/brands').expect(200);
      expect(list.body.data).toHaveLength(1);

      await call('delete', `/admin/brands/${brand.id}`).expect(204);
      await call('delete', `/admin/brands/${brand.id}`).expect(404);
    });

    it('answers 409 for a taken name or slug', async () => {
      await create('brands', { name: 'Satya' });
      const other = await create('brands', { name: 'Other' });

      await call('post', '/admin/brands').send({ name: 'Satya' }).expect(409);
      await call('patch', `/admin/brands/${other.id}`)
        .send({ slug: 'satya' })
        .expect(409);
    });

    it('keeps a brand that has products', async () => {
      const brand = await create('brands', { name: 'Satya' });
      const category = await create('categories', { name: 'Incense' });
      await makeProduct(category.id, brand.id);

      await call('delete', `/admin/brands/${brand.id}`).expect(409);
      expect(await prisma.brand.count()).toBe(1);
    });

    it.each([
      {},
      { name: '' },
      { name: null },
      { slug: 'Not A Slug' },
      { logoUrl: 'javascript:alert(1)' },
      { createdAt: '2020-01-01' },
    ])('rejects the update %j with 422', async (body) => {
      const brand = await create('brands', { name: 'Satya' });

      await call('patch', `/admin/brands/${brand.id}`).send(body).expect(422);
    });
  });

  describe('categories', () => {
    it('creates a tree, moves a branch and lists it flat', async () => {
      const incense = await create('categories', { name: 'Incense' });
      const sticks = await create('categories', {
        name: 'Sticks',
        parentId: incense.id,
      });

      const moved = await call('patch', `/admin/categories/${sticks.id}`)
        .send({ parentId: null })
        .expect(200);
      expect(moved.body.data.parentId).toBeNull();

      const list = await call('get', '/admin/categories').expect(200);
      expect(list.body.data).toHaveLength(2);
    });

    it('refuses a loop or an unknown parent', async () => {
      const a = await create('categories', { name: 'A' });
      const b = await create('categories', { name: 'B', parentId: a.id });

      for (const parentId of [
        a.id,
        b.id,
        '00000000-0000-4000-8000-000000000000',
      ]) {
        await call('patch', `/admin/categories/${a.id}`)
          .send({ parentId })
          .expect(422);
      }
    });

    it('never makes a loop when two moves run at once', async () => {
      const a = await create('categories', { name: 'A' });
      const b = await create('categories', { name: 'B' });

      const results = await Promise.all([
        call('patch', `/admin/categories/${a.id}`).send({ parentId: b.id }),
        call('patch', `/admin/categories/${b.id}`).send({ parentId: a.id }),
      ]);

      expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([
        200, 422,
      ]);
    });

    it('keeps a category with products or subcategories', async () => {
      const parent = await create('categories', { name: 'Parent' });
      const child = await create('categories', {
        name: 'Child',
        parentId: parent.id,
      });
      await makeProduct(child.id);

      await call('delete', `/admin/categories/${parent.id}`).expect(409);
      await call('delete', `/admin/categories/${child.id}`).expect(409);

      await prisma.product.deleteMany();
      await call('delete', `/admin/categories/${child.id}`).expect(204);
      await call('delete', `/admin/categories/${parent.id}`).expect(204);
    });

    it('answers 404 for an unknown id and 400 for a bad one', async () => {
      const unknown = '/admin/categories/00000000-0000-4000-8000-000000000000';

      await call('patch', unknown).send({ name: 'X' }).expect(404);
      await call('delete', unknown).expect(404);
      await call('delete', '/admin/categories/abc').expect(400);
    });
  });
});
