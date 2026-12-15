import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createFakeStripe,
  intentEvent,
  refundEvent,
} from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

type Role = 'CUSTOMER' | 'MANAGER' | 'ADMIN';

interface Body {
  data: {
    accessToken: string;
    order: { number: number };
  };
}

interface OrderBody {
  data: {
    id: string;
    number: number;
    status: string;
    needsRefund: boolean;
    carrier: string | null;
    trackingNumber: string | null;
    allowedStatuses: string[];
    couponCode: string | null;
    items: { sku: string; quantity: number }[];
    payments: { status: string; providerRef: string; rawEvent?: unknown }[];
    history: { status: string; note: string | null }[];
  };
  error?: string;
  message?: string;
  details?: { field: string }[];
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

interface Placed {
  id: string;
  number: number;
  variantId: string;
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. An admin refunds an order. This file places 6 orders
// (checkout allows 10 a minute).
describe('Admin order refunds (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const fake = createFakeStripe();
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, string>;
  let n = 0;

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'patch',
    path: string,
    role: Role | null = 'ADMIN',
  ) => {
    const req = http()[method](`/api/v1${path}`);
    return role ? req.set('Authorization', `Bearer ${tokens[role]}`) : req;
  };
  const setStatus = (
    order: Placed,
    body: object,
    role: Role | null = 'ADMIN',
  ) => call('patch', `/admin/orders/${order.id}/status`, role).send(body);

  async function register(role: Role): Promise<void> {
    const email = `${role.toLowerCase()}.refunds@example.com`;
    const password = 'Sup3r-secret-pass';
    await http()
      .post('/api/v1/auth/register')
      .send({ email, password, firstName: 'Test', lastName: 'User' })
      .expect(201);
    const user = await prisma.user.update({
      where: { email },
      data: { role },
    });
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    tokens[role] = (res.body as Body).data.accessToken;
    userIds[role] = user.id;
  }

  async function placeOrder(
    quantity = 2,
    couponCode?: string,
  ): Promise<Placed> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `ref-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Cedar ${n}`,
        slug: `ref-cedar-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `REF-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0]!.id;
    const buyer = tokens.CUSTOMER;
    await http()
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyer}`)
      .send({ variantId, quantity })
      .expect(201);
    const res = await http()
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyer}`)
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
      id: order.id,
      number,
      variantId,
      ref: order.payments[0]!.providerRef!,
      totalCents: order.totalCents,
    };
  }

  function webhook(event: object) {
    const { payload, header } = fake.sign(event);
    return http()
      .post('/api/v1/webhooks/stripe')
      .set('Stripe-Signature', header)
      .set('Content-Type', 'application/json')
      .send(payload)
      .expect(200);
  }

  const pay = (order: Placed) =>
    webhook(
      intentEvent('payment_intent.succeeded', {
        id: order.ref,
        amount: order.totalCents,
      }),
    );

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
    for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN'] as const) {
      await register(role);
    }
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  const refund = (
    order: Placed,
    body: object = {},
    role: Role | null = 'ADMIN',
  ) => call('post', `/admin/orders/${order.id}/refund`, role).send(body);

  const detail = async (order: Placed) =>
    (
      (await call('get', `/admin/orders/${order.id}`).expect(200))
        .body as OrderBody
    ).data;

  async function deliver(order: Placed): Promise<void> {
    await pay(order);
    await setStatus(order, { status: 'PROCESSING' }).expect(200);
    await setStatus(order, {
      status: 'SHIPPED',
      carrier: 'DHL',
      trackingNumber: 'JD01',
    }).expect(200);
    await setStatus(order, { status: 'DELIVERED' }).expect(200);
  }

  describe('who may refund', () => {
    it('is for admins only, not managers', async () => {
      const order = await placeOrder(1);
      await refund(order, {}, null).expect(401);
      await refund(order, {}, 'CUSTOMER').expect(403);
      await refund(order, {}, 'MANAGER').expect(403);
      expect(fake.refunded).toEqual([]);
    });
  });

  describe('what can be refunded', () => {
    let paid: Placed;
    let unpaid: Placed;

    beforeAll(async () => {
      paid = await placeOrder(1);
      await pay(paid);
      unpaid = await placeOrder(1);
    });

    it('wants a paid order cancelled first, and says refundable: false', async () => {
      expect((await detail(paid)).refundable).toBe(false);
      for (const status of ['PAID', 'PROCESSING']) {
        if (status === 'PROCESSING') {
          await setStatus(paid, { status: 'PROCESSING' }).expect(200);
        }
        const res = await refund(paid).expect(422);
        expect((res.body as OrderBody).error).toBe('REFUND_NOT_AVAILABLE');
        expect((res.body as OrderBody).message).toMatch(
          /Cancel the order first/,
        );
      }
      expect(fake.refunded).toEqual([]);
      expect(
        (await prisma.payment.findFirstOrThrow({ where: { orderId: paid.id } }))
          .status,
      ).toBe('CAPTURED');
    });

    it('refuses an order that was never paid', async () => {
      const res = await refund(unpaid).expect(422);
      expect((res.body as OrderBody).message).toBe(
        'No payment was received for this order',
      );
      expect(fake.refunded).toEqual([]);
    });

    it('answers 404 for an unknown order and 400 for a bad id', async () => {
      await call(
        'post',
        '/admin/orders/00000000-0000-4000-8000-0000000000ff/refund',
      )
        .send({})
        .expect(404);
      await call('post', '/admin/orders/nope/refund').send({}).expect(400);
    });

    it('refuses a note that is not valid', async () => {
      await refund(unpaid, { note: '   ' }).expect(422);
      await refund(unpaid, { note: 'x'.repeat(501) }).expect(422);
      await refund(unpaid, { amount: 100 }).expect(422);
    });
  });

  describe('refunding a cancelled order', () => {
    it('pays the money back, keeps the order cancelled and clears the flag', async () => {
      const order = await placeOrder(2);
      await pay(order);
      await setStatus(order, { status: 'CANCELLED' }).expect(200);
      expect(await detail(order)).toMatchObject({
        needsRefund: true,
        refundable: true,
      });
      const before = fake.refunded.length;

      const res = await refund(order).expect(200);
      const after = (res.body as OrderBody).data;
      expect(after).toMatchObject({
        status: 'CANCELLED',
        needsRefund: false,
        refundable: false,
      });
      expect(after.payments[0]!.status).toBe('REFUNDED');

      // One refund, for this payment, with a key that makes a retry safe.
      const payment = await prisma.payment.findFirstOrThrow({
        where: { orderId: order.id },
      });
      expect(fake.refunded.slice(before)).toEqual([
        { ref: order.ref, key: `refund-${payment.id}` },
      ]);

      // The stock came back when it was cancelled, and only then.
      expect(await stockOf(order.variantId)).toBe(5);

      // Stripe's webhook for the same refund changes nothing.
      await webhook(
        refundEvent(order.ref, {
          amount: order.totalCents,
          refunded: order.totalCents,
        }),
      );
      expect(await detail(order)).toMatchObject({
        status: 'CANCELLED',
        needsRefund: false,
      });
      expect(
        (await detail(order)).history.filter((h) => h.status === 'REFUNDED'),
      ).toHaveLength(0);

      // A second refund is refused and Stripe is not asked again.
      const again = await refund(order).expect(422);
      expect((again.body as OrderBody).message).toBe(
        'This order is already refunded',
      );
      expect(fake.refunded.length).toBe(before + 1);
    });
  });

  describe('refunding a delivered order', () => {
    it('ends the order as REFUNDED, with the note, and does not touch the stock', async () => {
      const order = await placeOrder(2);
      await deliver(order);
      expect(await detail(order)).toMatchObject({ refundable: true });

      const res = await refund(order, { note: 'Arrived broken' }).expect(200);
      const after = (res.body as OrderBody).data;
      expect(after).toMatchObject({
        status: 'REFUNDED',
        refundable: false,
        allowedStatuses: [],
      });
      expect(after.history.at(-1)).toEqual(
        expect.objectContaining({ status: 'REFUNDED', note: 'Arrived broken' }),
      );
      // The goods are with the customer: stock is a separate, manual return.
      expect(await stockOf(order.variantId)).toBe(3);
    });

    it('writes a default note when none is sent', async () => {
      const order = await placeOrder(1);
      await deliver(order);
      const res = await refund(order).expect(200);
      expect((res.body as OrderBody).data.history.at(-1)!.note).toBe(
        'Refunded by staff',
      );
    });
  });

  describe('when Stripe does not cooperate', () => {
    it('changes nothing when Stripe fails, and works on a second try', async () => {
      const order = await placeOrder(1);
      await deliver(order);
      const before = fake.refunded.length;

      fake.refundFails = true;
      try {
        const res = await refund(order).expect(502);
        expect((res.body as OrderBody).error).toBe('PAYMENT_PROVIDER_ERROR');
        expect(JSON.stringify(res.body)).not.toContain('Stripe is down');
      } finally {
        fake.refundFails = false;
      }
      expect(await detail(order)).toMatchObject({
        status: 'DELIVERED',
        refundable: true,
      });
      expect((await detail(order)).payments.map((p) => p.status)).toEqual([
        'CAPTURED',
      ]);
      expect(fake.refunded.length).toBe(before);

      await refund(order).expect(200);
      expect((await detail(order)).status).toBe('REFUNDED');
    });

    it('saves the refund when Stripe says it was already made', async () => {
      const order = await placeOrder(1);
      await deliver(order);
      fake.refundFails = 'already';
      try {
        await refund(order).expect(200);
      } finally {
        fake.refundFails = false;
      }
      expect(await detail(order)).toMatchObject({ status: 'REFUNDED' });
    });

    it('refunds once when the button is pressed twice at the same time', async () => {
      const order = await placeOrder(1);
      await deliver(order);
      const before = fake.refunded.length;

      const results = await Promise.all([refund(order), refund(order)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);

      // Both asked Stripe with the same key, which makes Stripe refund once.
      const keys = fake.refunded.slice(before).map((r) => r.key);
      expect(new Set(keys).size).toBe(1);
      const after = await detail(order);
      expect(after.status).toBe('REFUNDED');
      expect(after.history.filter((h) => h.status === 'REFUNDED')).toHaveLength(
        1,
      );
    });
  });
});
