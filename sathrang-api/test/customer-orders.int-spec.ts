import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { createFakeStripe, intentEvent } from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: {
    accessToken: string;
    guestToken: string;
    order: { number: number };
  };
  error?: string;
  message?: string;
}

interface OrderBody {
  data: Record<string, unknown> & {
    number: number;
    status: string;
    history: { status: string }[];
  };
  error?: string;
}

interface ListBody {
  data: { number: number; status: string; itemCount: number }[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

interface Placed {
  number: number;
  variantId: string;
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. A customer sees only their own orders, and can cancel one
// that is not paid yet. This file places 5 orders (checkout allows 10 a minute).
describe('Customer orders (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const fake = createFakeStripe();
  let n = 0;
  let anna: string;
  let ben: string;

  const http = () => request(app.getHttpServer());
  const as = (
    method: 'get' | 'post',
    path: string,
    bearer: string | undefined,
  ) => {
    const req = http()[method](`/api/v1${path}`);
    return bearer ? req.set('Authorization', `Bearer ${bearer}`) : req;
  };

  async function register(email: string): Promise<string> {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'Sup3r-secret-pass',
        firstName: 'Test',
        lastName: 'Buyer',
      })
      .expect(201);
    return (res.body as Body).data.accessToken;
  }

  async function placeOrder(
    bearer: string,
    quantity = 2,
    couponCode?: string,
  ): Promise<Placed> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `own-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `own-sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `OWN-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0]!.id;
    await as('post', '/cart/items', bearer)
      .send({ variantId, quantity })
      .expect(201);
    const res = await as('post', '/checkout', bearer)
      .send({
        shippingAddress: address,
        paymentProvider: 'STRIPE',
        ...(couponCode ? { couponCode } : {}),
      })
      .expect(201);
    const number = (res.body as Body).data.order.number;
    const order = await prisma.order.findUniqueOrThrow({
      where: { number },
      include: { payments: true },
    });
    return {
      number,
      variantId,
      ref: order.payments[0]!.providerRef!,
      totalCents: order.totalCents,
    };
  }

  function pay(order: Placed) {
    const { payload, header } = fake.sign(
      intentEvent('payment_intent.succeeded', {
        id: order.ref,
        amount: order.totalCents,
      }),
    );
    return http()
      .post('/api/v1/webhooks/stripe')
      .set('Stripe-Signature', header)
      .set('Content-Type', 'application/json')
      .send(payload)
      .expect(200);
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
      .useValue(fake.gateway)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>({
      rawBody: true,
    });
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
    anna = await register('anna.orders@example.com');
    ben = await register('ben.orders@example.com');
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  describe('a guest', () => {
    it('is asked to log in', async () => {
      await as('get', '/orders', undefined).expect(401);
      await as('get', '/orders/1', undefined).expect(401);
      await as('post', '/orders/1/cancel', undefined).expect(401);
    });
  });

  describe('looking at orders', () => {
    let paid: Placed;
    let waiting: Placed;
    let bens: Placed;

    beforeAll(async () => {
      paid = await placeOrder(anna, 2, 'WELCOME10');
      await pay(paid);
      waiting = await placeOrder(anna, 1);
      bens = await placeOrder(ben, 1);
    });

    it('lists only the customer’s own orders, newest first', async () => {
      const res = await as('get', '/orders', anna).expect(200);
      const body = res.body as ListBody;
      expect(body.data.map((o) => o.number)).toEqual([
        waiting.number,
        paid.number,
      ]);
      expect(body.data[1]).toMatchObject({
        status: 'PAID',
        itemCount: 2,
        currency: 'EUR',
      });
      expect(body.meta).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
      });
      // The list carries no details such as addresses.
      expect(body.data[0]).not.toHaveProperty('shippingAddress');
    });

    it('filters by status and pages through the list', async () => {
      const filtered = await as('get', '/orders?status=PAID', anna).expect(200);
      expect((filtered.body as ListBody).data.map((o) => o.number)).toEqual([
        paid.number,
      ]);

      const first = await as('get', '/orders?limit=1&page=1', anna).expect(200);
      const second = await as('get', '/orders?limit=1&page=2', anna).expect(
        200,
      );
      expect((first.body as ListBody).data[0]!.number).toBe(waiting.number);
      expect((second.body as ListBody).data[0]!.number).toBe(paid.number);
      expect((second.body as ListBody).meta).toMatchObject({
        total: 2,
        totalPages: 2,
      });
    });

    it('rejects an unknown status', async () => {
      await as('get', '/orders?status=SHIPPED_TO_MARS', anna).expect(422);
    });

    it('shows the details of an order', async () => {
      const res = await as('get', `/orders/${paid.number}`, anna).expect(200);
      const order = (res.body as OrderBody).data;
      expect(order).toMatchObject({
        number: paid.number,
        status: 'PAID',
        discountCents: 200,
        shippingCents: 500,
        cancellable: false,
        payment: { provider: 'STRIPE', status: 'CAPTURED' },
        shippingAddress: { fullName: 'Anna Owner', country: 'DE' },
        items: [{ quantity: 2, unitPriceCents: 1000, totalCents: 2000 }],
      });
      expect(order.history.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
      ]);
      // Nothing that could be used to pay, and no internal ids.
      expect(JSON.stringify(res.body)).not.toMatch(
        /clientSecret|providerRef|pi_test|rawEvent|"id"/,
      );
    });

    it('says that an unpaid order can still be cancelled', async () => {
      const res = await as('get', `/orders/${waiting.number}`, anna).expect(
        200,
      );
      expect((res.body as OrderBody).data).toMatchObject({
        status: 'PENDING_PAYMENT',
        cancellable: true,
      });
    });

    it('does not show someone else’s order, not even that it exists', async () => {
      await as('get', `/orders/${bens.number}`, anna).expect(404);
      await as('get', '/orders/999999', anna).expect(404);
      const list = await as('get', '/orders', ben).expect(200);
      expect((list.body as ListBody).data.map((o) => o.number)).toEqual([
        bens.number,
      ]);
    });

    it('rejects an order number that is not a number', async () => {
      await as('get', '/orders/abc', anna).expect(400);
    });
  });

  describe('cancelling', () => {
    it('cancels an unpaid order and gives everything back', async () => {
      const order = await placeOrder(anna, 2, 'WELCOME10');
      expect(await stockOf(order.variantId)).toBe(3);
      const usedBefore = (
        await prisma.coupon.findUniqueOrThrow({ where: { code: 'WELCOME10' } })
      ).usedCount;

      const res = await as(
        'post',
        `/orders/${order.number}/cancel`,
        anna,
      ).expect(200);
      expect((res.body as OrderBody).data).toMatchObject({
        status: 'CANCELLED',
        cancellable: false,
      });
      expect((res.body as OrderBody).data.history.map((h) => h.status)).toEqual(
        ['PENDING_PAYMENT', 'CANCELLED'],
      );

      expect(await stockOf(order.variantId)).toBe(5);
      expect(
        (
          await prisma.coupon.findUniqueOrThrow({
            where: { code: 'WELCOME10' },
          })
        ).usedCount,
      ).toBe(usedBefore - 1);
      // The customer can no longer pay it.
      expect(fake.cancelled).toContain(order.ref);
      const saved = await prisma.order.findUniqueOrThrow({
        where: { number: order.number },
        include: { statusHistory: true },
      });
      expect(saved.statusHistory.at(-1)!.note).toBe(
        'Cancelled by the customer',
      );

      // Asking again changes nothing and returns the order as it is.
      await as('post', `/orders/${order.number}/cancel`, anna).expect(200);
      expect(await stockOf(order.variantId)).toBe(5);
    });

    it('refuses an order that is already paid', async () => {
      const order = await placeOrder(anna, 1);
      await pay(order);

      const res = await as(
        'post',
        `/orders/${order.number}/cancel`,
        anna,
      ).expect(422);
      expect((res.body as OrderBody).error).toBe('INVALID_STATUS_TRANSITION');
      const saved = await prisma.order.findUniqueOrThrow({
        where: { number: order.number },
      });
      expect(saved.status).toBe('PAID');
      expect(await stockOf(order.variantId)).toBe(4);
    });

    it('leaves the order while its payment is going through, and works later', async () => {
      const order = await placeOrder(anna, 1);

      fake.cancelFails = 'succeeded';
      const res = await as(
        'post',
        `/orders/${order.number}/cancel`,
        anna,
      ).expect(409);
      expect((res.body as OrderBody).error).toBe('PAYMENT_IN_PROGRESS');
      expect(await stockOf(order.variantId)).toBe(4);

      fake.cancelFails = null;
      await as('post', `/orders/${order.number}/cancel`, anna).expect(200);
      expect(await stockOf(order.variantId)).toBe(5);
    });

    it('gives the stock back once when two cancels arrive together', async () => {
      const order = await placeOrder(anna, 2);
      expect(await stockOf(order.variantId)).toBe(3);

      const responses = await Promise.all([
        as('post', `/orders/${order.number}/cancel`, anna),
        as('post', `/orders/${order.number}/cancel`, anna),
      ]);
      expect(responses.map((r) => r.status)).toEqual([200, 200]);
      expect(await stockOf(order.variantId)).toBe(5);
      const returned = await prisma.stockMovement.count({
        where: { variantId: order.variantId, type: 'RESERVATION_RELEASE' },
      });
      expect(returned).toBe(1);
    });

    it('cannot cancel someone else’s order', async () => {
      const order = await placeOrder(ben, 1);
      await as('post', `/orders/${order.number}/cancel`, anna).expect(404);
      const saved = await prisma.order.findUniqueOrThrow({
        where: { number: order.number },
      });
      expect(saved.status).toBe('PENDING_PAYMENT');
      expect(await stockOf(order.variantId)).toBe(4);
    });
  });
});
