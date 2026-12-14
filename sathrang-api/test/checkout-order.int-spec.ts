import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { createFakeStripe } from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: {
    guestToken: string;
    accessToken: string;
    items: unknown[];
    order: Record<string, unknown> & { number: number };
    payment: Record<string, unknown>;
  };
  error?: string;
  details?: { field?: string; variantId?: string; available?: number }[];
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'de',
};

// Real PostgreSQL: an order touches the cart, stock, coupon and order tables
// in one transaction. The checkout route allows 10 requests a minute, so this
// file sends 9; the simultaneous requests are in checkout-order-races.
describe('Checkout: place an order (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let n = 0;

  const http = () => request(app.getHttpServer());

  async function makeVariant(stock: number) {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: { sku: `SAGE-${n}`, title: '50 g', priceCents: 1000, stock },
        },
      },
      include: { variants: true },
    });
    return product.variants[0]!.id;
  }

  /** Adds to a guest cart (the token is made on the first add) or a customer's. */
  async function addToCart(
    variantId: string,
    quantity: number,
    who: { guest?: string; bearer?: string } = {},
  ): Promise<string> {
    const req = http().post('/api/v1/cart/items');
    if (who.guest) req.set('X-Cart-Token', who.guest);
    if (who.bearer) req.set('Authorization', `Bearer ${who.bearer}`);
    const res = await req.send({ variantId, quantity }).expect(201);
    return (res.body as Body).data.guestToken;
  }

  function checkout(body: object, who: { guest?: string; bearer?: string }) {
    const req = http().post('/api/v1/checkout');
    if (who.guest) req.set('X-Cart-Token', who.guest);
    if (who.bearer) req.set('Authorization', `Bearer ${who.bearer}`);
    return req.send({ paymentProvider: 'STRIPE', ...body });
  }

  const stockOf = async (id: string) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PaymentGateway)
      .useValue(createFakeStripe().gateway)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    await prisma.coupon.create({
      data: { code: 'WELCOME10', type: 'PERCENT', value: 10 },
    });
    await prisma.setting.createMany({
      data: [
        { key: 'shipping', value: { flatRateCents: 500, freeOverCents: null } },
        { key: 'tax', value: { rateBasisPoints: 2200 } },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  describe('a guest', () => {
    let variantId: string;
    let token: string;

    beforeAll(async () => {
      variantId = await makeVariant(5);
      token = await addToCart(variantId, 2);
    });

    it('places an order with a typed address and a coupon', async () => {
      const res = await checkout(
        {
          email: ' Anna@Example.com ',
          shippingAddress: address,
          couponCode: ' welcome10 ',
          note: ' Ring the bell ',
        },
        { guest: token },
      ).expect(201);

      const { order, payment } = (res.body as Body).data;
      expect(order).toMatchObject({
        status: 'PENDING_PAYMENT',
        email: 'anna@example.com',
        currency: 'EUR',
        subtotalCents: 2000,
        discountCents: 200,
        shippingCents: 500,
        taxCents: 396,
        totalCents: 2696,
        items: [
          {
            sku: `SAGE-${n}`,
            quantity: 2,
            unitPriceCents: 1000,
            totalCents: 2000,
          },
        ],
      });
      // The browser gets what it needs to pay, and the order starts unpaid.
      expect(payment).toEqual({
        provider: 'STRIPE',
        status: 'PENDING',
        clientSecret: expect.stringMatching(/^pi_test_\d+_secret_/) as string,
      });

      const saved = await prisma.order.findUniqueOrThrow({
        where: { number: order.number },
        include: { payments: true, statusHistory: true, items: true },
      });
      expect(saved).toMatchObject({
        userId: null,
        note: 'Ring the bell',
        totalCents: 2696,
        // The address is a copy, with the country in capitals.
        shippingAddress: { ...address, country: 'DE', phone: null },
      });
      expect(saved.billingAddress).toEqual(saved.shippingAddress);
      expect(saved.items[0]).toMatchObject({
        variantId,
        productTitle: `Sage ${n}`,
      });
      expect(saved.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
      ]);
      expect(saved.payments).toMatchObject([
        {
          provider: 'STRIPE',
          status: 'PENDING',
          amountCents: 2696,
          providerRef: expect.stringMatching(/^pi_test_\d+$/) as string,
        },
      ]);

      // Stock is taken and written to the history, and the coupon is counted.
      expect(await stockOf(variantId)).toBe(3);
      const movements = await prisma.stockMovement.findMany({
        where: { orderId: saved.id },
      });
      expect(movements).toMatchObject([
        { variantId, type: 'SALE', quantity: -2 },
      ]);
      const coupon = await prisma.coupon.findUniqueOrThrow({
        where: { code: 'WELCOME10' },
      });
      expect(coupon.usedCount).toBe(1);
      expect(saved.couponId).toBe(coupon.id);

      // The cart is empty, and the guest keeps the same token.
      const cart = await http().get('/api/v1/cart').set('X-Cart-Token', token);
      expect((cart.body as Body).data).toMatchObject({
        items: [],
        guestToken: token,
      });
    });

    it('cannot order the same cart twice', async () => {
      const res = await checkout(
        { email: 'anna@example.com', shippingAddress: address },
        { guest: token },
      ).expect(400);

      expect((res.body as Body).error).toBe('EMPTY_CART');
    });

    it('needs a shipping address', async () => {
      const res = await checkout(
        { email: 'anna@example.com' },
        { guest: token },
      ).expect(422);

      expect((res.body as Body).details).toMatchObject([
        { field: 'shippingAddress' },
      ]);
    });

    it('needs an email', async () => {
      const res = await checkout(
        { shippingAddress: address },
        { guest: token },
      ).expect(422);

      expect((res.body as Body).details).toMatchObject([{ field: 'email' }]);
    });

    it('has no saved addresses', async () => {
      await checkout(
        {
          email: 'anna@example.com',
          shippingAddressId: '7d6c3c1e-9a43-4b8e-a1f2-0c5a5b9e1d11',
        },
        { guest: token },
      ).expect(404);
    });

    it('is refused as a whole when a line is out of stock: nothing changes', async () => {
      const id = await makeVariant(3);
      const guest = await addToCart(id, 3);
      await prisma.productVariant.update({
        where: { id },
        data: { stock: 1 },
      });
      const orders = await prisma.order.count();
      const used = (
        await prisma.coupon.findUniqueOrThrow({ where: { code: 'WELCOME10' } })
      ).usedCount;

      const res = await checkout(
        {
          email: 'anna@example.com',
          shippingAddress: address,
          couponCode: 'WELCOME10',
        },
        { guest },
      ).expect(409);

      expect((res.body as Body).error).toBe('OUT_OF_STOCK');
      expect((res.body as Body).details).toMatchObject([
        { variantId: id, available: 1 },
      ]);
      expect(await stockOf(id)).toBe(1);
      expect(await prisma.order.count()).toBe(orders);
      expect(
        (
          await prisma.coupon.findUniqueOrThrow({
            where: { code: 'WELCOME10' },
          })
        ).usedCount,
      ).toBe(used);
      expect(await prisma.cartItem.count({ where: { variantId: id } })).toBe(1);
    });

    it('keeps the stock when the coupon is refused', async () => {
      const id = await makeVariant(4);
      const guest = await addToCart(id, 1);

      const res = await checkout(
        {
          email: 'anna@example.com',
          shippingAddress: address,
          couponCode: 'NOPE',
        },
        { guest },
      ).expect(422);

      expect((res.body as Body).error).toBe('INVALID_COUPON');
      expect(await stockOf(id)).toBe(4);
      expect(await prisma.cartItem.count({ where: { variantId: id } })).toBe(1);
    });
  });

  describe('a customer', () => {
    let bearer: string;
    let userId: string;
    let savedId: string;

    beforeAll(async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({
          email: 'buyer@example.com',
          password: 'Sup3r-secret-pass',
          firstName: 'Bea',
          lastName: 'Buyer',
        })
        .expect(201);
      bearer = (res.body as Body).data.accessToken;
      userId = (
        await prisma.user.findUniqueOrThrow({
          where: { email: 'buyer@example.com' },
        })
      ).id;
      savedId = (
        await prisma.address.create({
          data: {
            userId,
            fullName: 'Bea Buyer',
            line1: '2 Side Street',
            city: 'Hamburg',
            postalCode: '20095',
            country: 'DE',
            isDefaultShipping: true,
            isDefaultBilling: true,
          },
        })
      ).id;
    });

    it('orders with a saved address, and the account email is the default', async () => {
      const variantId = await makeVariant(5);
      await addToCart(variantId, 1, { bearer });

      const res = await checkout(
        { shippingAddressId: savedId },
        { bearer },
      ).expect(201);

      const saved = await prisma.order.findUniqueOrThrow({
        where: { number: (res.body as Body).data.order.number },
      });
      expect(saved).toMatchObject({
        userId,
        email: 'buyer@example.com',
        shippingAddress: {
          fullName: 'Bea Buyer',
          line1: '2 Side Street',
          city: 'Hamburg',
          phone: null,
        },
      });
      // A copy: it has no id or owner, and the billing address defaults to it.
      expect(saved.shippingAddress).not.toHaveProperty('id');
      expect(saved.billingAddress).toEqual(saved.shippingAddress);
      expect(await stockOf(variantId)).toBe(4);
    });

    it("cannot use another person's address", async () => {
      const other = await prisma.user.create({
        data: {
          email: 'other@example.com',
          passwordHash: 'x',
          firstName: 'Olga',
          lastName: 'Other',
        },
      });
      const foreign = await prisma.address.create({
        data: {
          userId: other.id,
          fullName: 'Olga Other',
          line1: '3 Far Street',
          city: 'Munich',
          postalCode: '80331',
          country: 'DE',
        },
      });
      const variantId = await makeVariant(5);
      await addToCart(variantId, 1, { bearer });

      await checkout({ shippingAddressId: foreign.id }, { bearer }).expect(404);

      expect(await stockOf(variantId)).toBe(5);
    });
  });
});
