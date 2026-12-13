import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { newImageKey } from '../src/modules/media/image-rules';
import { ObjectStorage } from '../src/modules/media/object-storage';
import { PrismaService } from '../src/prisma/prisma.service';
import { FAKE_CDN, InMemoryStorage } from './helpers/in-memory-storage';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: any;
  details?: { field: string; message: string }[];
}

const MISSING = '00000000-0000-4000-8000-000000000000';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

// Real PostgreSQL: the product row lock, the cascade and the positions are the
// point. The file storage is a fake in memory.
describe('Catalog admin: product images (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let storage: InMemoryStorage;
  const tokens = {} as Record<Role, string>;
  let categoryId: string;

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

  /** A file in storage, as `POST /admin/media` leaves it. Returns its URL. */
  async function uploaded(): Promise<string> {
    const key = newImageKey('image/png');
    await storage.put(key, PNG, 'image/png');
    return storage.urlFor(key);
  }

  async function product(
    slug = 'sage',
    status: 'DRAFT' | 'PUBLISHED' = 'DRAFT',
  ) {
    return prisma.product.create({
      data: {
        title: slug,
        slug,
        categoryId,
        status,
        variants: {
          create: { sku: slug.toUpperCase(), priceCents: 500, stock: 0 },
        },
      },
    });
  }

  /** Attaches through the API and returns the image row. */
  async function attach(
    productId: string,
    extra: Record<string, unknown> = {},
  ): Promise<{ id: string; url: string; position: number }> {
    const url = await uploaded();
    const res = await call('post', `/admin/products/${productId}/images`)
      .send({ url, ...extra })
      .expect(201);
    return body(res).data;
  }

  /** The ids in display order, read from the database. */
  async function order(productId: string): Promise<string[]> {
    const rows = await prisma.productImage.findMany({
      where: { productId },
      orderBy: { position: 'asc' },
    });
    return rows.map((row) => row.id);
  }

  async function positions(productId: string): Promise<number[]> {
    const rows = await prisma.productImage.findMany({ where: { productId } });
    return rows.map((row) => row.position).sort((a, b) => a - b);
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    storage = new InMemoryStorage();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(ObjectStorage)
      .useValue(storage)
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
          firstName: 'Test',
          lastName: 'User',
        })
        .expect(201);
      tokens[role] = (
        res.body as { data: { accessToken: string } }
      ).data.accessToken;
      await prisma.user.update({ where: { email }, data: { role } });
    }
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  beforeEach(async () => {
    storage.files.clear();
    storage.removed.length = 0;
    storage.failing = false;
    await prisma.product.deleteMany();
    await prisma.brand.deleteMany();
    await prisma.category.deleteMany();
    categoryId = (
      await prisma.category.create({
        data: { name: 'Incense', slug: 'incense' },
      })
    ).id;
  });

  describe('access', () => {
    it('is for staff only', async () => {
      const p = await product();
      const url = await uploaded();
      const path = `/admin/products/${p.id}/images`;
      await request(app.getHttpServer())
        .post(`/api/v1${path}`)
        .send({ url })
        .expect(401);
      await call('post', path, 'CUSTOMER').send({ url }).expect(403);
      await call('patch', `${path}/reorder`, 'CUSTOMER')
        .send({ imageIds: [] })
        .expect(403);
      await call('delete', `/admin/images/${MISSING}`, 'CUSTOMER').expect(403);
      await call('post', path, 'MANAGER').send({ url }).expect(201);
    });
  });

  describe('attach', () => {
    it('attaches an uploaded image first at position 0', async () => {
      const p = await product();
      const url = await uploaded();

      const res = await call('post', `/admin/products/${p.id}/images`)
        .send({ url, alt: '  White sage  ' })
        .expect(201);

      expect(body(res).data).toMatchObject({
        productId: p.id,
        url,
        alt: 'White sage',
        position: 0,
      });
    });

    it('adds later images last', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id);
      const c = await attach(p.id);
      expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);
    });

    it('inserts at a position and moves the others down', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id);

      const c = await attach(p.id, { position: 0 });
      const d = await attach(p.id, { position: 2 });

      expect(c.position).toBe(0);
      expect(d.position).toBe(2);
      expect(await order(p.id)).toEqual([c.id, a.id, d.id, b.id]);
      expect(await positions(p.id)).toEqual([0, 1, 2, 3]);
    });

    it('puts an image last when the position is past the end', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id, { position: 7 });
      expect(await order(p.id)).toEqual([a.id, b.id]);
      expect(b.position).toBe(1);
    });

    it('closes up positions that are not 0..n-1 already', async () => {
      const p = await product();
      for (const position of [0, 0, 0]) {
        await prisma.productImage.create({
          data: { productId: p.id, url: 'https://old.example/x.png', position },
        });
      }
      await attach(p.id);
      expect(await positions(p.id)).toEqual([0, 1, 2, 3]);
    });

    it('stores no alt as null', async () => {
      const p = await product();
      const image = await attach(p.id, { alt: null });
      expect(
        (await prisma.productImage.findUnique({ where: { id: image.id } }))
          ?.alt,
      ).toBeNull();
    });

    it('404s for a product that does not exist', async () => {
      const url = await uploaded();
      await call('post', `/admin/products/${MISSING}/images`)
        .send({ url })
        .expect(404);
    });

    it('rejects an address that is not one of ours', async () => {
      const p = await product();
      for (const url of [
        'https://evil.example.com/images/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.png',
        `${FAKE_CDN}/private/report.pdf`,
        `${FAKE_CDN}/images/../private/report.pdf`,
        `${FAKE_CDN}.evil.io/images/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.png`,
      ]) {
        const res = await call('post', `/admin/products/${p.id}/images`)
          .send({ url })
          .expect(422);
        expect(body(res).details?.[0]?.field).toBe('url');
      }
      expect(await prisma.productImage.count()).toBe(0);
    });

    it('rejects a body that is not valid', async () => {
      const p = await product();
      const url = await uploaded();
      for (const invalid of [
        {},
        { url: 'not a url' },
        { url, position: -1 },
        { url, position: 10 },
        { url, position: 1.5 },
        { url, alt: 'x'.repeat(201) },
        { url, alt: 5 },
      ]) {
        await call('post', `/admin/products/${p.id}/images`)
          .send(invalid)
          .expect(422);
      }
      await call('post', '/admin/products/not-a-uuid/images')
        .send({ url })
        .expect(400);
    });

    it('refuses the same image twice on one product', async () => {
      const p = await product();
      const url = await uploaded();
      await call('post', `/admin/products/${p.id}/images`)
        .send({ url })
        .expect(201);
      await call('post', `/admin/products/${p.id}/images`)
        .send({ url })
        .expect(409);
      expect(await prisma.productImage.count()).toBe(1);
    });

    it('allows at most 10 images', async () => {
      const p = await product();
      for (let i = 0; i < 10; i++) await attach(p.id);
      const url = await uploaded();
      const res = await call('post', `/admin/products/${p.id}/images`)
        .send({ url })
        .expect(422);
      expect(body(res).details?.[0]?.message).toMatch(/at most 10/);
      expect(await prisma.productImage.count()).toBe(10);
    });

    it('keeps positions unique when many are attached at the same time', async () => {
      const p = await product();
      const urls = await Promise.all(Array.from({ length: 6 }, uploaded));

      const results = await Promise.all(
        urls.map((url) =>
          call('post', `/admin/products/${p.id}/images`).send({
            url,
            position: 0,
          }),
        ),
      );

      expect(results.map((r) => r.status)).toEqual(Array(6).fill(201));
      expect(await positions(p.id)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('stops at 10 even when many are attached at the same time', async () => {
      const p = await product();
      for (let i = 0; i < 8; i++) await attach(p.id);
      const urls = await Promise.all(Array.from({ length: 5 }, uploaded));

      const results = await Promise.all(
        urls.map((url) =>
          call('post', `/admin/products/${p.id}/images`).send({ url }),
        ),
      );

      expect(results.filter((r) => r.status === 201)).toHaveLength(2);
      expect(results.filter((r) => r.status === 422)).toHaveLength(3);
      expect(
        await prisma.productImage.count({ where: { productId: p.id } }),
      ).toBe(10);
    });
  });

  describe('reorder', () => {
    it('sets the order and returns the images in it', async () => {
      const p = await product();
      const [a, b, c] = [
        await attach(p.id),
        await attach(p.id),
        await attach(p.id),
      ];

      const res = await call('patch', `/admin/products/${p.id}/images/reorder`)
        .send({ imageIds: [c.id, a.id, b.id] })
        .expect(200);

      expect(body(res).data.map((i: { id: string }) => i.id)).toEqual([
        c.id,
        a.id,
        b.id,
      ]);
      expect(
        body(res).data.map((i: { position: number }) => i.position),
      ).toEqual([0, 1, 2]);
      expect(await order(p.id)).toEqual([c.id, a.id, b.id]);
    });

    it('changes the main image that the admin list and the shop show', async () => {
      const p = await product('sage', 'PUBLISHED');
      const a = await attach(p.id);
      const b = await attach(p.id);

      await call('patch', `/admin/products/${p.id}/images/reorder`)
        .send({ imageIds: [b.id, a.id] })
        .expect(200);

      const list = await call('get', '/admin/products').expect(200);
      expect(body(list).data[0].image.url).toBe(b.url);
      const shop = await request(app.getHttpServer())
        .get('/api/v1/products/sage')
        .expect(200);
      expect(body(shop).data.images.map((i: { url: string }) => i.url)).toEqual(
        [b.url, a.url],
      );
      expect(body(shop).data.image.url).toBe(b.url);
    });

    it('rejects a list that leaves an image out', async () => {
      const p = await product();
      const a = await attach(p.id);
      await attach(p.id);
      const res = await call('patch', `/admin/products/${p.id}/images/reorder`)
        .send({ imageIds: [a.id] })
        .expect(422);
      expect(body(res).details?.[0]?.field).toBe('imageIds');
    });

    it("rejects another product's image, an unknown one and a repeated one", async () => {
      const p = await product('sage');
      const other = await product('cedar');
      const a = await attach(p.id);
      const b = await attach(p.id);
      const foreign = await attach(other.id);
      const path = `/admin/products/${p.id}/images/reorder`;

      await call('patch', path)
        .send({ imageIds: [a.id, foreign.id] })
        .expect(422);
      await call('patch', path)
        .send({ imageIds: [a.id, MISSING] })
        .expect(422);
      await call('patch', path)
        .send({ imageIds: [a.id, a.id] })
        .expect(422);
      await call('patch', path)
        .send({ imageIds: [a.id, b.id, foreign.id] })
        .expect(422);
      await call('patch', path)
        .send({ imageIds: ['nope', b.id] })
        .expect(422);
      await call('patch', path).send({}).expect(422);

      expect(await order(p.id)).toEqual([a.id, b.id]);
      expect(await order(other.id)).toEqual([foreign.id]);
    });

    it('accepts an empty list for a product without images', async () => {
      const p = await product();
      const res = await call('patch', `/admin/products/${p.id}/images/reorder`)
        .send({ imageIds: [] })
        .expect(200);
      expect(body(res).data).toEqual([]);
    });

    it('404s for a product that does not exist', async () => {
      await call('patch', `/admin/products/${MISSING}/images/reorder`)
        .send({ imageIds: [] })
        .expect(404);
    });
  });

  describe('delete', () => {
    it('removes the image, closes the gap and deletes the file', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id);
      const c = await attach(p.id);
      const keyOfB = storage.keyFor(b.url)!;

      await call('delete', `/admin/images/${b.id}`).expect(204);

      expect(await order(p.id)).toEqual([a.id, c.id]);
      expect(await positions(p.id)).toEqual([0, 1]);
      expect(storage.files.has(keyOfB)).toBe(false);
      expect(storage.removed).toEqual([keyOfB]);
    });

    it('404s for an image that does not exist, or one that is gone', async () => {
      const p = await product();
      const a = await attach(p.id);
      await call('delete', `/admin/images/${MISSING}`).expect(404);
      await call('delete', `/admin/images/${a.id}`).expect(204);
      await call('delete', `/admin/images/${a.id}`).expect(404);
      await call('delete', '/admin/images/not-a-uuid').expect(400);
    });

    it('keeps the file while another product still uses it', async () => {
      const p = await product('sage');
      const other = await product('cedar');
      const shared = await attach(p.id);
      await prisma.productImage.create({
        data: { productId: other.id, url: shared.url, position: 0 },
      });

      await call('delete', `/admin/images/${shared.id}`).expect(204);

      expect(storage.files.has(storage.keyFor(shared.url)!)).toBe(true);
      expect(storage.removed).toEqual([]);
    });

    it('keeps the file while a brand or a category uses it', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id);
      await prisma.brand.create({
        data: { name: 'Natura', slug: 'natura', logoUrl: a.url },
      });
      await prisma.category.update({
        where: { id: categoryId },
        data: { imageUrl: b.url },
      });

      await call('delete', `/admin/images/${a.id}`).expect(204);
      await call('delete', `/admin/images/${b.id}`).expect(204);

      expect(storage.removed).toEqual([]);
      expect(storage.files.size).toBe(2);
    });

    it('never touches a file that is not ours', async () => {
      const p = await product();
      const old = await prisma.productImage.create({
        data: {
          productId: p.id,
          url: 'https://old.example.com/photo.png',
          position: 0,
        },
      });
      await call('delete', `/admin/images/${old.id}`).expect(204);
      expect(storage.removed).toEqual([]);
    });

    it('still succeeds when the file cannot be removed', async () => {
      const p = await product();
      const a = await attach(p.id);
      storage.failing = true;

      await call('delete', `/admin/images/${a.id}`).expect(204);

      expect(await prisma.productImage.count()).toBe(0);
      expect(storage.files.has(storage.keyFor(a.url)!)).toBe(true);
    });

    it('keeps positions 0..n-1 when images are deleted at the same time', async () => {
      const p = await product();
      const images = [];
      for (let i = 0; i < 6; i++) images.push(await attach(p.id));

      const results = await Promise.all(
        [images[0]!, images[2]!, images[3]!].map((image) =>
          call('delete', `/admin/images/${image.id}`),
        ),
      );

      expect(results.map((r) => r.status)).toEqual([204, 204, 204]);
      expect(await positions(p.id)).toEqual([0, 1, 2]);
      expect(await order(p.id)).toEqual([
        images[1]!.id,
        images[4]!.id,
        images[5]!.id,
      ]);
    });
  });

  describe('deleting a product', () => {
    it('deletes the files of its images', async () => {
      const p = await product();
      const a = await attach(p.id);
      const b = await attach(p.id);

      await call('delete', `/admin/products/${p.id}`).expect(204);

      expect(await prisma.productImage.count()).toBe(0);
      expect(storage.removed.sort()).toEqual(
        [storage.keyFor(a.url)!, storage.keyFor(b.url)!].sort(),
      );
    });

    it('keeps the files when the product cannot be deleted (stock history)', async () => {
      const p = await product();
      const a = await attach(p.id);
      const variant = await prisma.productVariant.findFirstOrThrow({
        where: { productId: p.id },
      });
      await prisma.stockMovement.create({
        data: { variantId: variant.id, type: 'PURCHASE', quantity: 5 },
      });

      await call('delete', `/admin/products/${p.id}`).expect(409);

      expect(await prisma.productImage.count()).toBe(1);
      expect(storage.files.has(storage.keyFor(a.url)!)).toBe(true);
      expect(storage.removed).toEqual([]);
    });
  });
});
