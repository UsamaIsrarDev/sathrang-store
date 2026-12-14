import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { OrdersService } from '../src/modules/orders/orders.service';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { StripePaymentGateway } from '../src/modules/payments/stripe-payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createFakeStripe,
  intentEvent,
  refundEvent,
} from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: { guestToken: string };
  error?: string;
  received?: boolean;
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

interface PlacedOrder {
  id: string;
  number: number;
  totalCents: number;
  ref: string;
}

// Real PostgreSQL and the real Stripe gateway: the signature check and the
// event parsing are the production code, only the calls to Stripe are faked.
// A webhook is not rate limited; the checkout route allows 10 a minute, so
// this file places 7 orders.
describe('Payments: Stripe webhook (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const fake = createFakeStripe();
  let n = 0;

  const http = () => request(app.getHttpServer());

  /** Sends an event signed like Stripe signs it. */
  function webhook(event: object, secret?: string) {
    const { payload, header } = fake.sign(event, secret);
    return http()
      .post('/api/v1/webhooks/stripe')
      .set('Stripe-Signature', header)
      .set('Content-Type', 'application/json')
      .send(payload);
  }

  async function placeOrder(): Promise<PlacedOrder> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `hook-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `hook-sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `HOOK-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const added = await http()
      .post('/api/v1/cart/items')
      .send({ variantId: product.variants[0]!.id, quantity: 1 })
      .expect(201);
    const token = (added.body as Body).data.guestToken;
    const res = await http()
      .post('/api/v1/checkout')
      .set('X-Cart-Token', token)
      .send({
        email: `hook${n}@example.com`,
        shippingAddress: address,
        paymentProvider: 'STRIPE',
      })
      .expect(201);
    const number = (res.body as { data: { order: { number: number } } }).data
      .order.number;
    const order = await prisma.order.findUniqueOrThrow({
      where: { number },
      include: { payments: true },
    });
    return {
      id: order.id,
      number,
      totalCents: order.totalCents,
      ref: order.payments[0]!.providerRef!,
    };
  }

  const reload = (id: string) =>
    prisma.order.findUniqueOrThrow({
      where: { id },
      include: {
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PaymentGateway)
      .useValue(fake.gateway)
      .compile();
    // `rawBody` keeps the exact bytes: the signature is over them.
    app = moduleRef.createNestApplication<INestApplication<App>>({
      rawBody: true,
    });
    configureApp(app);
    await app.init();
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

  describe('the signature', () => {
    let order: PlacedOrder;

    beforeAll(async () => {
      order = await placeOrder();
    });

    const succeeded = () =>
      intentEvent('payment_intent.succeeded', {
        id: order.ref,
        amount: order.totalCents,
      });

    it('refuses a request with no signature', async () => {
      const res = await http()
        .post('/api/v1/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(succeeded()))
        .expect(400);
      expect((res.body as Body).error).toBe('INVALID_SIGNATURE');
    });

    it('refuses a signature made with another secret', async () => {
      const res = await webhook(
        succeeded(),
        'whsec_someone_elses_secret_01',
      ).expect(400);
      expect((res.body as Body).error).toBe('INVALID_SIGNATURE');
    });

    it('refuses a body that was changed after it was signed', async () => {
      const { payload, header } = fake.sign(succeeded());
      await http()
        .post('/api/v1/webhooks/stripe')
        .set('Stripe-Signature', header)
        .set('Content-Type', 'application/json')
        .send(payload.replace('"succeeded"', '"succeeded" '))
        .expect(400);
    });

    it('changes nothing when the signature is wrong', async () => {
      const saved = await reload(order.id);
      expect(saved.status).toBe('PENDING_PAYMENT');
      expect(saved.payments[0]!.status).toBe('PENDING');
    });
  });

  describe('a payment that succeeds', () => {
    let order: PlacedOrder;
    const event = () =>
      intentEvent('payment_intent.succeeded', {
        id: order.ref,
        amount: order.totalCents,
      });

    beforeAll(async () => {
      order = await placeOrder();
    });

    it('marks the payment captured and the order paid', async () => {
      const res = await webhook(event()).expect(200);
      // Stripe only reads the status; the answer is not the usual envelope.
      expect(res.body).toEqual({ received: true });

      const saved = await reload(order.id);
      expect(saved.status).toBe('PAID');
      expect(saved.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
      ]);
      expect(saved.payments[0]).toMatchObject({
        status: 'CAPTURED',
        rawEvent: {
          type: 'payment_intent.succeeded',
          objectId: order.ref,
          amountCents: order.totalCents,
        },
      });
    });

    it('answers 200 and changes nothing when the event comes again', async () => {
      await webhook(event()).expect(200);
      const saved = await reload(order.id);
      expect(saved.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
      ]);
    });

    it('does not undo the payment when a late "failed" arrives', async () => {
      await webhook(
        intentEvent('payment_intent.payment_failed', {
          id: order.ref,
          amount: order.totalCents,
        }),
      ).expect(200);
      const saved = await reload(order.id);
      expect(saved.status).toBe('PAID');
      expect(saved.payments[0]!.status).toBe('CAPTURED');
    });

    it('answers 200 for an event about a payment it does not know', async () => {
      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: 'pi_not_ours',
          amount: 100,
        }),
      ).expect(200);
    });

    it('answers 200 for an event type it does not use', async () => {
      await webhook({
        id: 'evt_other',
        object: 'event',
        type: 'customer.created',
        created: 1_790_000_000,
        data: { object: { id: 'cus_1', object: 'customer' } },
      }).expect(200);
    });
  });

  describe('a payment that fails and is tried again', () => {
    it('keeps the order waiting, then accepts the second try', async () => {
      const order = await placeOrder();

      await webhook(
        intentEvent('payment_intent.payment_failed', {
          id: order.ref,
          amount: order.totalCents,
          failureCode: 'card_declined',
        }),
      ).expect(200);
      let saved = await reload(order.id);
      expect(saved.status).toBe('PENDING_PAYMENT');
      expect(saved.payments[0]).toMatchObject({
        status: 'FAILED',
        rawEvent: { failureCode: 'card_declined' },
      });

      // The customer tries another card on the same payment.
      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents,
        }),
      ).expect(200);
      saved = await reload(order.id);
      expect(saved.status).toBe('PAID');
      expect(saved.payments[0]!.status).toBe('CAPTURED');
    });
  });

  describe('a payment of a different amount', () => {
    it('does not mark the order paid', async () => {
      const order = await placeOrder();
      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents - 1,
        }),
      ).expect(200);
      let saved = await reload(order.id);
      expect(saved.status).toBe('PENDING_PAYMENT');
      expect(saved.payments[0]!.status).toBe('PENDING');

      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents,
          currency: 'usd',
        }),
      ).expect(200);
      saved = await reload(order.id);
      expect(saved.status).toBe('PENDING_PAYMENT');
    });
  });

  describe('a refund', () => {
    it('refunds the order only when the whole charge is refunded', async () => {
      const order = await placeOrder();
      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents,
        }),
      ).expect(200);

      await webhook(
        refundEvent(order.ref, { amount: order.totalCents, refunded: 100 }),
      ).expect(200);
      let saved = await reload(order.id);
      expect(saved.status).toBe('PAID');
      expect(saved.payments[0]!.status).toBe('CAPTURED');

      await webhook(
        refundEvent(order.ref, {
          amount: order.totalCents,
          refunded: order.totalCents,
        }),
      ).expect(200);
      saved = await reload(order.id);
      expect(saved.status).toBe('REFUNDED');
      expect(saved.payments[0]!.status).toBe('REFUNDED');
      expect(saved.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
        'REFUNDED',
      ]);
    });
  });

  describe('a payment that arrives after the order was cancelled', () => {
    it('records the payment and leaves the order cancelled', async () => {
      const order = await placeOrder();
      await app
        .get(OrdersService)
        .releaseUnpaid(order.id, 'Cancelled for the test');

      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents,
        }),
      ).expect(200);

      // The goods went back on the shelf, so the order must not become paid.
      // The payment is recorded (CAPTURED) so that it can be refunded.
      const saved = await reload(order.id);
      expect(saved.status).toBe('CANCELLED');
      expect(saved.payments[0]!.status).toBe('CAPTURED');
    });
  });

  describe('the same event many times at once', () => {
    it('marks the order paid once, and is never rate limited', async () => {
      const order = await placeOrder();
      const event = intentEvent('payment_intent.succeeded', {
        id: order.ref,
        amount: order.totalCents,
      });

      const responses = await Promise.all(
        Array.from({ length: 12 }, () => webhook(event)),
      );
      expect(responses.map((r) => r.status)).toEqual(Array(12).fill(200));

      const saved = await reload(order.id);
      expect(saved.status).toBe('PAID');
      expect(saved.statusHistory.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
      ]);
    });
  });
});

describe('Payments: webhook without a signing secret', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PaymentGateway)
      .useValue(new StripePaymentGateway({}))
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>({
      rawBody: true,
    });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 503, so Stripe sends the event again later', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/webhooks/stripe')
      .set('Stripe-Signature', 't=1,v1=abc')
      .set('Content-Type', 'application/json')
      .send('{}')
      .expect(503);
    expect((res.body as Body).error).toBe('WEBHOOKS_UNAVAILABLE');
  });
});
