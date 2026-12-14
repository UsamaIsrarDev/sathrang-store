import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { StripePaymentGateway } from '../src/modules/payments/stripe-payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { createFakeStripe } from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: {
    guestToken: string;
    items: { variantId: string; quantity: number }[];
    order: { number: number };
    payment: { clientSecret: string };
  };
  error?: string;
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

// Starting the payment is the one step that talks to another company. These
// tests cover what the customer and the shop are left with when it fails or
// when payments are not set up. Each app allows 10 checkouts a minute.
describe('Checkout: starting the payment (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let n = 0;

  async function startApp(gateway: PaymentGateway) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .compile();
    const app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    return app;
  }

  async function makeVariant(stock: number) {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `pay-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `pay-sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: { sku: `PAY-${n}`, title: '50 g', priceCents: 1000, stock },
        },
      },
      include: { variants: true },
    });
    return product.variants[0]!.id;
  }

  const stockOf = async (id: string) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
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
    await db.close();
  });

  describe('when the provider is down', () => {
    const fake = createFakeStripe();
    let app: INestApplication<App>;
    let variantId: string;
    let token: string;

    const http = () => request(app.getHttpServer());
    const checkout = () =>
      http().post('/api/v1/checkout').set('X-Cart-Token', token).send({
        email: 'anna@example.com',
        shippingAddress: address,
        couponCode: 'WELCOME10',
        paymentProvider: 'STRIPE',
      });

    beforeAll(async () => {
      app = await startApp(fake.gateway);
      variantId = await makeVariant(5);
      const res = await http()
        .post('/api/v1/cart/items')
        .send({ variantId, quantity: 2 })
        .expect(201);
      token = (res.body as Body).data.guestToken;
    });

    afterAll(async () => {
      await app.close();
    });

    it('cancels the order and gives back the stock, the coupon and the cart', async () => {
      fake.failing = true;
      const res = await checkout().expect(502);
      expect((res.body as Body).error).toBe('PAYMENT_PROVIDER_ERROR');

      const order = await prisma.order.findFirstOrThrow({
        where: { email: 'anna@example.com', items: { some: { variantId } } },
        include: { statusHistory: true, payments: true },
      });
      expect(order.status).toBe('CANCELLED');
      expect(order.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'CANCELLED',
      ]);
      expect(order.payments).toMatchObject([
        { status: 'FAILED', providerRef: null },
      ]);

      // The stock came back, and the history shows both movements.
      expect(await stockOf(variantId)).toBe(5);
      const movements = await prisma.stockMovement.findMany({
        where: { orderId: order.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(movements.map((m) => [m.type, m.quantity])).toEqual([
        ['SALE', -2],
        ['RESERVATION_RELEASE', 2],
      ]);

      // The coupon use was given back.
      const coupon = await prisma.coupon.findUniqueOrThrow({
        where: { code: 'WELCOME10' },
      });
      expect(coupon.usedCount).toBe(0);

      // The customer still has the cart and can try again.
      const cart = await http().get('/api/v1/cart').set('X-Cart-Token', token);
      expect((cart.body as Body).data.items).toMatchObject([
        { variantId, quantity: 2 },
      ]);
    });

    it('works on the next try once the provider is back', async () => {
      fake.failing = false;
      const res = await checkout().expect(201);
      expect((res.body as Body).data.payment.clientSecret).toMatch(
        /^pi_test_\d+_secret_/,
      );
      expect(await stockOf(variantId)).toBe(3);
      const coupon = await prisma.coupon.findUniqueOrThrow({
        where: { code: 'WELCOME10' },
      });
      expect(coupon.usedCount).toBe(1);
    });

    it('asks Stripe for the exact total, with a key that makes a retry safe', async () => {
      const order = await prisma.order.findFirstOrThrow({
        where: { status: 'PENDING_PAYMENT', items: { some: { variantId } } },
        include: { payments: true },
      });
      const [payment] = order.payments;
      expect(fake.created.at(-1)).toMatchObject({
        id: payment!.providerRef,
        amount: order.totalCents,
        currency: 'eur',
      });
      expect(fake.idempotencyKeys.at(-1)).toBe(`payment-${payment!.id}`);
    });
  });

  describe('when payments are not set up', () => {
    let app: INestApplication<App>;
    let variantId: string;
    let token: string;

    beforeAll(async () => {
      // No Stripe key: the same state as a development server without one.
      app = await startApp(new StripePaymentGateway({}));
      variantId = await makeVariant(4);
      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .send({ variantId, quantity: 1 })
        .expect(201);
      token = (res.body as Body).data.guestToken;
    });

    afterAll(async () => {
      await app.close();
    });

    it('refuses the order before anything is taken', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/checkout')
        .set('X-Cart-Token', token)
        .send({
          email: 'ben@example.com',
          shippingAddress: address,
          paymentProvider: 'STRIPE',
        })
        .expect(503);
      expect((res.body as Body).error).toBe('PAYMENTS_UNAVAILABLE');

      expect(await stockOf(variantId)).toBe(4);
      expect(
        await prisma.order.count({ where: { email: 'ben@example.com' } }),
      ).toBe(0);
      const cart = await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('X-Cart-Token', token);
      expect((cart.body as Body).data.items).toHaveLength(1);
    });
  });
});
