import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { OrderExpiryService } from '../src/modules/payments/order-expiry.service';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { createFakeStripe, intentEvent } from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: { guestToken: string; order: { number: number } };
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

const MINUTE = 60_000;

interface Placed {
  id: string;
  variantId: string;
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. Orders are made through the API and then moved back in
// time, so the sweep sees them as old. This file places 5 orders (the checkout
// route allows 10 a minute).
describe('Orders: expiry of unpaid orders (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let expiry: OrderExpiryService;
  const fake = createFakeStripe();
  let n = 0;

  const http = () => request(app.getHttpServer());

  async function placeOrder(couponCode?: string): Promise<Placed> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `exp-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `exp-sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `EXP-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0]!.id;
    const added = await http()
      .post('/api/v1/cart/items')
      .send({ variantId, quantity: 2 })
      .expect(201);
    const res = await http()
      .post('/api/v1/checkout')
      .set('X-Cart-Token', (added.body as Body).data.guestToken)
      .send({
        email: `exp${n}@example.com`,
        shippingAddress: address,
        paymentProvider: 'STRIPE',
        ...(couponCode ? { couponCode } : {}),
      })
      .expect(201);
    const order = await prisma.order.findUniqueOrThrow({
      where: { number: (res.body as Body).data.order.number },
      include: { payments: true },
    });
    return {
      id: order.id,
      variantId,
      ref: order.payments[0]!.providerRef!,
      totalCents: order.totalCents,
    };
  }

  /** Makes the order look as if it was placed `minutes` ago. */
  const age = (id: string, minutes: number) =>
    prisma.order.update({
      where: { id },
      data: { placedAt: new Date(Date.now() - minutes * MINUTE) },
    });

  const reload = (id: string) =>
    prisma.order.findUniqueOrThrow({
      where: { id },
      include: {
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

  const stockOf = async (id: string) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  function paid(order: Placed) {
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
      .send(payload);
  }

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
    expiry = app.get(OrderExpiryService);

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

  it('cancels an order that was not paid in time and gives everything back', async () => {
    const order = await placeOrder('WELCOME10');
    expect(await stockOf(order.variantId)).toBe(3);
    await age(order.id, 31);

    expect(await expiry.expireUnpaid()).toBe(1);

    const saved = await reload(order.id);
    expect(saved.status).toBe('CANCELLED');
    expect(saved.statusHistory.map((h) => [h.status, h.note])).toEqual([
      ['PENDING_PAYMENT', null],
      ['CANCELLED', 'Not paid within 30 minutes'],
    ]);
    expect(saved.payments[0]!.status).toBe('FAILED');
    expect(await stockOf(order.variantId)).toBe(5);
    const movements = await prisma.stockMovement.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(movements.map((m) => [m.type, m.quantity])).toEqual([
      ['SALE', -2],
      ['RESERVATION_RELEASE', 2],
    ]);
    expect(
      (await prisma.coupon.findUniqueOrThrow({ where: { code: 'WELCOME10' } }))
        .usedCount,
    ).toBe(0);
    // The customer can no longer pay it: the payment was cancelled at Stripe.
    expect(fake.cancelled).toContain(order.ref);
  });

  it('does nothing the second time', async () => {
    expect(await expiry.expireUnpaid()).toBe(0);
  });

  it('leaves an order that is still within the time', async () => {
    const order = await placeOrder();
    await age(order.id, 29);

    expect(await expiry.expireUnpaid()).toBe(0);
    expect((await reload(order.id)).status).toBe('PENDING_PAYMENT');
    expect(await stockOf(order.variantId)).toBe(3);
  });

  it('never cancels an order that was paid, however old', async () => {
    const order = await placeOrder();
    await paid(order).expect(200);
    await age(order.id, 600);

    expect(await expiry.expireUnpaid()).toBe(0);
    expect((await reload(order.id)).status).toBe('PAID');
    expect(await stockOf(order.variantId)).toBe(3);
  });

  it('leaves the order alone while its payment cannot be cancelled, and retries', async () => {
    const order = await placeOrder();
    await age(order.id, 45);

    // Stripe says the payment just went through: it must not be cancelled.
    fake.cancelFails = 'succeeded';
    expect(await expiry.expireUnpaid()).toBe(0);
    expect((await reload(order.id)).status).toBe('PENDING_PAYMENT');
    expect(await stockOf(order.variantId)).toBe(3);

    // The next sweep, with Stripe answering again, finishes the job.
    fake.cancelFails = null;
    expect(await expiry.expireUnpaid()).toBe(1);
    expect((await reload(order.id)).status).toBe('CANCELLED');
    expect(await stockOf(order.variantId)).toBe(5);
  });

  it('ends in one consistent state when the payment arrives during the sweep', async () => {
    const order = await placeOrder();
    await age(order.id, 40);

    await Promise.all([expiry.expireUnpaid(), paid(order)]);

    const saved = await reload(order.id);
    if (saved.status === 'PAID') {
      // The payment won: the goods stay taken and nothing was released.
      expect(await stockOf(order.variantId)).toBe(3);
      expect(saved.payments[0]!.status).toBe('CAPTURED');
    } else {
      // The sweep won: the stock is back, and a payment that still arrived
      // is recorded so that it can be refunded.
      expect(saved.status).toBe('CANCELLED');
      expect(await stockOf(order.variantId)).toBe(5);
    }
    expect(saved.statusHistory.at(-1)!.status).toBe(saved.status);
  });
});
