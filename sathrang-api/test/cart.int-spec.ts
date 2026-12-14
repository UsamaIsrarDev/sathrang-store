import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { newGuestToken } from '../src/modules/cart/cart-rules';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Line {
  id: string;
  variantId: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  available: boolean;
  availableQuantity: number;
  image: string | null;
}
interface Cart {
  items: Line[];
  itemCount: number;
  subtotalCents: number;
  currency: string;
  guestToken: string | null;
  adjustments?: { variantId: string; requested: number; added: number }[];
}
interface Body {
  data: Cart;
  error?: string;
  details?: { field?: string; variantId?: string; available?: number }[];
}

const MISSING = '00000000-0000-4000-8000-000000000000';

// Real PostgreSQL: the cart lock, the unique line and the merge transaction are
// the point.
describe('Cart (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let customerToken: string;
  let customerId: string;
  let categoryId: string;
  let n = 0;

  const http = () => request(app.getHttpServer());
  const body = (res: { body: unknown }) => res.body as Body;

  /** A request as a guest (token optional) or as the customer. */
  function call(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    who: { guest?: string; customer?: boolean } = {},
  ) {
    const req = http()[method](`/api/v1${path}`);
    if (who.guest) req.set('X-Cart-Token', who.guest);
    if (who.customer) req.set('Authorization', `Bearer ${customerToken}`);
    return req;
  }

  /** A published product with one variant per entry. */
  async function product(
    variants: { stock?: number; isActive?: boolean; priceCents?: number }[] = [
      {},
    ],
    status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' = 'PUBLISHED',
  ) {
    n += 1;
    return prisma.product.create({
      data: {
        title: `Product ${n}`,
        slug: `cart-product-${n}`,
        status,
        categoryId,
        images: {
          create: [
            { url: `https://img.test/${n}-b.jpg`, position: 1 },
            { url: `https://img.test/${n}-a.jpg`, position: 0 },
          ],
        },
        variants: {
          create: variants.map((v, i) => ({
            sku: `CART-${n}-${i + 1}`,
            title: `Variant ${i + 1}`,
            priceCents: v.priceCents ?? 500,
            stock: v.stock ?? 10,
            isActive: v.isActive ?? true,
            position: i,
          })),
        },
      },
      include: { variants: { orderBy: { position: 'asc' } } },
    });
  }

  /** Adds to a guest cart and returns the cart and its token. */
  async function guestAdd(variantId: string, quantity: number, token?: string) {
    const res = await call('post', '/cart/items', { guest: token })
      .send({ variantId, quantity })
      .expect(201);
    const cart = body(res).data;
    return { cart, token: cart.guestToken as string };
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

    const res = await http()
      .post('/api/v1/auth/register')
      .send({
        email: 'cart-customer@example.com',
        password: 'Sup3r-secret-pass',
        firstName: 'Cart',
        lastName: 'Customer',
      })
      .expect(201);
    customerToken = (res.body as { data: { accessToken: string } }).data
      .accessToken;
    customerId = (
      await prisma.user.findUniqueOrThrow({
        where: { email: 'cart-customer@example.com' },
      })
    ).id;
    categoryId = (
      await prisma.category.create({
        data: { name: 'Cart category', slug: 'cart-category' },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  afterEach(async () => {
    await prisma.cart.deleteMany();
  });

  describe('as a guest', () => {
    it('shows an empty cart without making one', async () => {
      const res = await call('get', '/cart').expect(200);
      expect(body(res).data).toEqual({
        items: [],
        itemCount: 0,
        subtotalCents: 0,
        currency: 'EUR',
        guestToken: null,
      });
      expect(await prisma.cart.count()).toBe(0);
    });

    it('gets a token on the first add and keeps the cart with it', async () => {
      const p = await product([{ priceCents: 590 }]);
      const variantId = p.variants[0]!.id;

      const first = await guestAdd(variantId, 2);
      expect(first.token).toMatch(/^g_[A-Za-z0-9_-]{43}$/);
      expect(first.cart.items).toHaveLength(1);
      expect(first.cart.items[0]).toMatchObject({
        variantId,
        quantity: 2,
        unitPriceCents: 590,
        lineTotalCents: 1180,
        available: true,
        // The first image by position, not the first created.
        image: `https://img.test/${n}-a.jpg`,
      });
      expect(first.cart.subtotalCents).toBe(1180);
      expect(first.cart.itemCount).toBe(2);

      // Adding the same variant again adds to the line.
      const second = await guestAdd(variantId, 3, first.token);
      expect(second.token).toBe(first.token);
      expect(second.cart.items).toHaveLength(1);
      expect(second.cart.items[0]!.quantity).toBe(5);

      const read = await call('get', '/cart', { guest: first.token }).expect(
        200,
      );
      expect(body(read).data.items[0]!.quantity).toBe(5);
      expect(await prisma.cart.count()).toBe(1);
    });

    it('never adopts a token the client made up', async () => {
      const p = await product();
      const invented = newGuestToken();
      const { token } = await guestAdd(p.variants[0]!.id, 1, invented);
      expect(token).not.toBe(invented);
      expect(await prisma.cart.count({ where: { guestToken: invented } })).toBe(
        0,
      );
    });

    it('treats a malformed token like no token', async () => {
      const p = await product();
      const { token } = await guestAdd(p.variants[0]!.id, 1, 'not-a-token');
      expect(token).toMatch(/^g_/);
      const res = await call('get', '/cart', { guest: 'not-a-token' }).expect(
        200,
      );
      expect(body(res).data.items).toEqual([]);
    });

    it("keeps one guest out of another guest's cart", async () => {
      const p = await product();
      const a = await guestAdd(p.variants[0]!.id, 1);
      const b = await guestAdd(p.variants[0]!.id, 4);
      const lineOfA = a.cart.items[0]!.id;

      await call('patch', `/cart/items/${lineOfA}`, { guest: b.token })
        .send({ quantity: 9 })
        .expect(404);
      await call('delete', `/cart/items/${lineOfA}`, { guest: b.token }).expect(
        404,
      );
      const read = await call('get', '/cart', { guest: a.token }).expect(200);
      expect(body(read).data.items[0]!.quantity).toBe(1);
    });

    it('does not leave a cart behind when the first add is refused', async () => {
      await call('post', '/cart/items')
        .send({ variantId: MISSING, quantity: 1 })
        .expect(404);
      const sold = await product([{ stock: 0 }]);
      await call('post', '/cart/items')
        .send({ variantId: sold.variants[0]!.id, quantity: 1 })
        .expect(409);
      expect(await prisma.cart.count()).toBe(0);
    });
  });

  describe('adding', () => {
    it('refuses more than the stock with OUT_OF_STOCK', async () => {
      const p = await product([{ stock: 5 }]);
      const variantId = p.variants[0]!.id;
      const res = await call('post', '/cart/items')
        .send({ variantId, quantity: 6 })
        .expect(409);
      expect(body(res)).toMatchObject({
        error: 'OUT_OF_STOCK',
        details: [{ variantId, available: 5 }],
      });
    });

    it('counts what is already in the line', async () => {
      const p = await product([{ stock: 5 }]);
      const variantId = p.variants[0]!.id;
      const { token } = await guestAdd(variantId, 3);
      await call('post', '/cart/items', { guest: token })
        .send({ variantId, quantity: 3 })
        .expect(409);
      const read = await call('get', '/cart', { guest: token }).expect(200);
      expect(body(read).data.items[0]!.quantity).toBe(3);
    });

    it('does not reveal a stock above 10', async () => {
      const p = await product([{ stock: 40 }]);
      const variantId = p.variants[0]!.id;
      const { token } = await guestAdd(variantId, 40);
      const res = await call('post', '/cart/items', { guest: token })
        .send({ variantId, quantity: 1 })
        .expect(409);
      expect(body(res).details).toEqual([{ variantId, available: 10 }]);
    });

    it('never lets parallel adds pass the stock', async () => {
      const p = await product([{ stock: 5 }]);
      const variantId = p.variants[0]!.id;
      const { token } = await guestAdd(variantId, 1);

      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          call('post', '/cart/items', { guest: token })
            .send({ variantId, quantity: 1 })
            .then((res) => res.status),
        ),
      );
      // One unit was already in the cart: 4 more fit.
      expect(results.filter((s) => s === 201)).toHaveLength(4);
      expect(results.filter((s) => s === 409)).toHaveLength(4);
      const read = await call('get', '/cart', { guest: token }).expect(200);
      expect(body(read).data.items[0]!.quantity).toBe(5);
    });

    it('hides a variant that is switched off or not published', async () => {
      const off = await product([{ isActive: false }]);
      const draft = await product([{}], 'DRAFT');
      const archived = await product([{}], 'ARCHIVED');
      for (const p of [off, draft, archived]) {
        await call('post', '/cart/items')
          .send({ variantId: p.variants[0]!.id, quantity: 1 })
          .expect(404);
      }
    });

    it('holds at most 99 units in a line', async () => {
      const p = await product([{ stock: 500 }]);
      const variantId = p.variants[0]!.id;
      await call('post', '/cart/items')
        .send({ variantId, quantity: 100 })
        .expect(422);
      const { token } = await guestAdd(variantId, 99);
      const res = await call('post', '/cart/items', { guest: token })
        .send({ variantId, quantity: 1 })
        .expect(422);
      expect(body(res).details?.[0]?.field).toBe('quantity');
    });

    it('rejects bad bodies', async () => {
      const p = await product();
      const variantId = p.variants[0]!.id;
      for (const bad of [
        { variantId, quantity: 0 },
        { variantId, quantity: -1 },
        { variantId, quantity: 1.5 },
        { variantId: 'nope', quantity: 1 },
        { quantity: 1 },
        { variantId, quantity: 1, price: 1 },
      ]) {
        await call('post', '/cart/items').send(bad).expect(422);
      }
      expect(await prisma.cart.count()).toBe(0);
    });
  });

  describe('changing the cart', () => {
    it('sets the quantity of a line', async () => {
      const p = await product([{ stock: 5 }]);
      const { cart, token } = await guestAdd(p.variants[0]!.id, 2);
      const lineId = cart.items[0]!.id;

      const res = await call('patch', `/cart/items/${lineId}`, { guest: token })
        .send({ quantity: 4 })
        .expect(200);
      expect(body(res).data.items[0]!.quantity).toBe(4);

      const over = await call('patch', `/cart/items/${lineId}`, {
        guest: token,
      })
        .send({ quantity: 6 })
        .expect(409);
      expect(body(over).error).toBe('OUT_OF_STOCK');

      for (const quantity of [0, -2]) {
        await call('patch', `/cart/items/${lineId}`, { guest: token })
          .send({ quantity })
          .expect(422);
      }
      await call('patch', `/cart/items/${MISSING}`, { guest: token })
        .send({ quantity: 1 })
        .expect(404);
      await call('patch', '/cart/items/not-a-uuid', { guest: token })
        .send({ quantity: 1 })
        .expect(400);
    });

    it('lowers a line that is above the stock', async () => {
      const p = await product([{ stock: 8 }]);
      const variantId = p.variants[0]!.id;
      const { cart, token } = await guestAdd(variantId, 8);
      await prisma.productVariant.update({
        where: { id: variantId },
        data: { stock: 3 },
      });
      const res = await call('patch', `/cart/items/${cart.items[0]!.id}`, {
        guest: token,
      })
        .send({ quantity: 3 })
        .expect(200);
      expect(body(res).data.items[0]).toMatchObject({
        quantity: 3,
        available: true,
      });
    });

    it('removes a line and empties the cart', async () => {
      const a = await product();
      const b = await product();
      const first = await guestAdd(a.variants[0]!.id, 1);
      const { cart, token } = await guestAdd(b.variants[0]!.id, 2, first.token);
      expect(cart.items).toHaveLength(2);

      const removed = await call('delete', `/cart/items/${cart.items[0]!.id}`, {
        guest: token,
      }).expect(200);
      expect(body(removed).data.items).toHaveLength(1);
      await call('delete', `/cart/items/${cart.items[0]!.id}`, {
        guest: token,
      }).expect(404);

      const emptied = await call('delete', '/cart', { guest: token }).expect(
        200,
      );
      expect(body(emptied).data).toMatchObject({
        items: [],
        subtotalCents: 0,
        // The token still works after the cart is emptied.
        guestToken: token,
      });
      await call('delete', '/cart').expect(200);
    });
  });

  describe('lines that can no longer be bought', () => {
    it('are shown, marked, and left out of the subtotal', async () => {
      const ok = await product([{ priceCents: 100 }]);
      const sold = await product([{ priceCents: 200, stock: 6 }]);
      const off = await product([{ priceCents: 300 }]);
      const { token } = await guestAdd(ok.variants[0]!.id, 2);
      await guestAdd(sold.variants[0]!.id, 5, token);
      await guestAdd(off.variants[0]!.id, 1, token);

      await prisma.productVariant.update({
        where: { id: sold.variants[0]!.id },
        data: { stock: 2 },
      });
      await prisma.productVariant.update({
        where: { id: off.variants[0]!.id },
        data: { isActive: false },
      });

      const res = await call('get', '/cart', { guest: token }).expect(200);
      const lines = Object.fromEntries(
        body(res).data.items.map((l) => [l.variantId, l]),
      );
      expect(lines[ok.variants[0]!.id]).toMatchObject({
        available: true,
        availableQuantity: 10,
      });
      expect(lines[sold.variants[0]!.id]).toMatchObject({
        quantity: 5,
        available: false,
        availableQuantity: 2,
        lineTotalCents: 1000,
      });
      expect(lines[off.variants[0]!.id]).toMatchObject({
        available: false,
        availableQuantity: 0,
      });
      // Only the first line can be bought: 2 x 100.
      expect(body(res).data.subtotalCents).toBe(200);
      expect(body(res).data.itemCount).toBe(8);
    });

    it('show the current price, not the price at the time of adding', async () => {
      const p = await product([{ priceCents: 400 }]);
      const { token } = await guestAdd(p.variants[0]!.id, 2);
      await prisma.productVariant.update({
        where: { id: p.variants[0]!.id },
        data: { priceCents: 450 },
      });
      const res = await call('get', '/cart', { guest: token }).expect(200);
      expect(body(res).data.subtotalCents).toBe(900);
    });

    it('cannot be raised', async () => {
      const p = await product();
      const { cart, token } = await guestAdd(p.variants[0]!.id, 1);
      await prisma.productVariant.update({
        where: { id: p.variants[0]!.id },
        data: { isActive: false },
      });
      await call('patch', `/cart/items/${cart.items[0]!.id}`, { guest: token })
        .send({ quantity: 2 })
        .expect(404);
      // But it can still be removed.
      await call('delete', `/cart/items/${cart.items[0]!.id}`, {
        guest: token,
      }).expect(200);
    });
  });

  describe('as a customer', () => {
    it('has one cart that belongs to the user, with no guest token', async () => {
      const p = await product();
      const res = await call('post', '/cart/items', { customer: true })
        .send({ variantId: p.variants[0]!.id, quantity: 2 })
        .expect(201);
      expect(body(res).data.guestToken).toBeNull();

      const cart = await prisma.cart.findUniqueOrThrow({
        where: { userId: customerId },
      });
      expect(cart.guestToken).toBeNull();

      // The same cart on the next request, from any device.
      const read = await call('get', '/cart', { customer: true }).expect(200);
      expect(body(read).data.items[0]!.quantity).toBe(2);
    });

    it('ignores a guest token on the normal routes', async () => {
      const p = await product();
      const guest = await guestAdd(p.variants[0]!.id, 7);
      const res = await call('get', '/cart', {
        customer: true,
        guest: guest.token,
      }).expect(200);
      expect(body(res).data.items).toEqual([]);
    });

    it('is made once, even when the first adds come together', async () => {
      const p = await product([{ stock: 20 }]);
      const statuses = await Promise.all(
        Array.from({ length: 6 }, () =>
          call('post', '/cart/items', { customer: true })
            .send({ variantId: p.variants[0]!.id, quantity: 1 })
            .then((res) => res.status),
        ),
      );
      expect(statuses.every((s) => s === 201)).toBe(true);
      expect(await prisma.cart.count({ where: { userId: customerId } })).toBe(
        1,
      );
      const read = await call('get', '/cart', { customer: true }).expect(200);
      expect(body(read).data.items[0]!.quantity).toBe(6);
    });

    it('is refused with 401 on a bad token, not treated as a guest', async () => {
      await http()
        .get('/api/v1/cart')
        .set('Authorization', 'Bearer not-a-real-token')
        .expect(401);
      await http()
        .post('/api/v1/cart/items')
        .set('Authorization', 'Bearer not-a-real-token')
        .send({ variantId: MISSING, quantity: 1 })
        .expect(401);
      expect(await prisma.cart.count()).toBe(0);
    });
  });

  describe('merge after login', () => {
    it('needs a login', async () => {
      const p = await product();
      const { token } = await guestAdd(p.variants[0]!.id, 1);
      await call('post', '/cart/merge', { guest: token }).expect(401);
      expect(await prisma.cart.count()).toBe(1);
    });

    it('moves the guest lines into the customer cart and deletes the guest cart', async () => {
      const a = await product([{ stock: 10 }]);
      const b = await product([{ stock: 10 }]);
      const shared = a.variants[0]!.id;
      await call('post', '/cart/items', { customer: true })
        .send({ variantId: shared, quantity: 2 })
        .expect(201);
      const guest = await guestAdd(shared, 3);
      await guestAdd(b.variants[0]!.id, 4, guest.token);

      const res = await call('post', '/cart/merge', {
        customer: true,
        guest: guest.token,
      }).expect(200);
      const lines = Object.fromEntries(
        body(res).data.items.map((l) => [l.variantId, l.quantity]),
      );
      expect(lines).toEqual({ [shared]: 5, [b.variants[0]!.id]: 4 });
      expect(body(res).data.adjustments).toEqual([]);
      expect(body(res).data.guestToken).toBeNull();

      // The guest cart is gone, and its token shows an empty cart.
      expect(await prisma.cart.count({ where: { userId: null } })).toBe(0);
      const old = await call('get', '/cart', { guest: guest.token }).expect(
        200,
      );
      expect(body(old).data.items).toEqual([]);
    });

    it('can be repeated without adding twice', async () => {
      const p = await product();
      const guest = await guestAdd(p.variants[0]!.id, 2);
      for (let i = 0; i < 3; i++) {
        const res = await call('post', '/cart/merge', {
          customer: true,
          guest: guest.token,
        }).expect(200);
        expect(body(res).data.items[0]!.quantity).toBe(2);
      }
    });

    it('does not double the lines when two merges come together', async () => {
      const p = await product([{ stock: 20 }]);
      const guest = await guestAdd(p.variants[0]!.id, 3);
      const statuses = await Promise.all(
        Array.from({ length: 4 }, () =>
          call('post', '/cart/merge', {
            customer: true,
            guest: guest.token,
          }).then((res) => res.status),
        ),
      );
      expect(statuses.every((s) => s === 200)).toBe(true);
      const read = await call('get', '/cart', { customer: true }).expect(200);
      expect(body(read).data.items).toHaveLength(1);
      expect(body(read).data.items[0]!.quantity).toBe(3);
    });

    it('keeps what fits and reports the rest instead of failing', async () => {
      const limited = await product([{ stock: 10 }]);
      const gone = await product([{ stock: 10 }]);
      const off = await product([{ stock: 10 }]);
      await call('post', '/cart/items', { customer: true })
        .send({ variantId: limited.variants[0]!.id, quantity: 4 })
        .expect(201);
      const guest = await guestAdd(limited.variants[0]!.id, 5);
      await guestAdd(gone.variants[0]!.id, 2, guest.token);
      await guestAdd(off.variants[0]!.id, 1, guest.token);

      await prisma.productVariant.update({
        where: { id: limited.variants[0]!.id },
        data: { stock: 6 },
      });
      await prisma.productVariant.update({
        where: { id: gone.variants[0]!.id },
        data: { stock: 0 },
      });
      await prisma.productVariant.update({
        where: { id: off.variants[0]!.id },
        data: { isActive: false },
      });

      const res = await call('post', '/cart/merge', {
        customer: true,
        guest: guest.token,
      }).expect(200);
      const lines = Object.fromEntries(
        body(res).data.items.map((l) => [l.variantId, l.quantity]),
      );
      // 4 + 5 would be 9, the stock is 6. The other two add nothing.
      expect(lines).toEqual({ [limited.variants[0]!.id]: 6 });
      expect(body(res).data.adjustments).toEqual(
        expect.arrayContaining([
          { variantId: limited.variants[0]!.id, requested: 5, added: 2 },
          { variantId: gone.variants[0]!.id, requested: 2, added: 0 },
          { variantId: off.variants[0]!.id, requested: 1, added: 0 },
        ]),
      );
      expect(body(res).data.adjustments).toHaveLength(3);
    });

    it('returns the customer cart when there is no usable token', async () => {
      const p = await product();
      await call('post', '/cart/items', { customer: true })
        .send({ variantId: p.variants[0]!.id, quantity: 2 })
        .expect(201);
      for (const guest of [undefined, 'garbage', newGuestToken()]) {
        const res = await call('post', '/cart/merge', {
          customer: true,
          guest,
        }).expect(200);
        expect(body(res).data.items[0]!.quantity).toBe(2);
        expect(body(res).data.adjustments).toEqual([]);
      }
    });

    it('never takes the cart of another customer', async () => {
      const p = await product();
      await call('post', '/cart/items', { customer: true })
        .send({ variantId: p.variants[0]!.id, quantity: 2 })
        .expect(201);
      // A user cart has no guest token, so no header value can point at it.
      const mine = await prisma.cart.findUniqueOrThrow({
        where: { userId: customerId },
      });
      const res = await call('post', '/cart/merge', {
        customer: true,
        guest: mine.id,
      }).expect(200);
      expect(body(res).data.items[0]!.quantity).toBe(2);
      expect(await prisma.cart.count({ where: { userId: customerId } })).toBe(
        1,
      );
    });
  });
});
