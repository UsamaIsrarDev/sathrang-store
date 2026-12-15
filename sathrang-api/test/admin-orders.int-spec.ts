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

interface ListBody {
  data: {
    id: string;
    number: number;
    status: string;
    needsRefund: boolean;
    guest: boolean;
    itemCount: number;
  }[];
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
  id: string;
  number: number;
  variantId: string;
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. Staff list and look at orders and move them along their
// flow. This file places 6 orders (checkout allows 10 a minute).
describe('Admin orders (real PostgreSQL)', () => {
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
    const email = `${role.toLowerCase()}.orders@example.com`;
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
      data: { name: `Cat ${n}`, slug: `adm-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Cedar ${n}`,
        slug: `adm-cedar-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `ADM-${n}`,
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

  describe('who may use it', () => {
    it('is for staff only', async () => {
      await call('get', '/admin/orders', null).expect(401);
      await call('get', '/admin/orders', 'CUSTOMER').expect(403);
      await call('get', '/admin/orders', 'MANAGER').expect(200);
      await call('get', '/admin/orders', 'ADMIN').expect(200);
      const id = '00000000-0000-4000-8000-000000000001';
      await call('get', `/admin/orders/${id}`, 'CUSTOMER').expect(403);
      await call('patch', `/admin/orders/${id}/status`, 'CUSTOMER')
        .send({ status: 'PROCESSING' })
        .expect(403);
    });
  });

  describe('looking at orders', () => {
    let paid: Placed;
    let waiting: Placed;

    beforeAll(async () => {
      paid = await placeOrder(2, 'WELCOME10');
      await pay(paid);
      waiting = await placeOrder(1);
    });

    it('lists every order, newest first, with the flags staff need', async () => {
      const res = await call('get', '/admin/orders').expect(200);
      const body = res.body as ListBody;
      expect(body.data.map((o) => o.number)).toEqual([
        waiting.number,
        paid.number,
      ]);
      expect(body.data[1]).toMatchObject({
        id: paid.id,
        status: 'PAID',
        itemCount: 2,
        guest: false,
        needsRefund: false,
      });
      expect(body.meta).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
      });
      expect(body.data[0]).not.toHaveProperty('shippingAddress');
    });

    it('filters by status', async () => {
      const res = await call('get', '/admin/orders?status=PAID').expect(200);
      expect((res.body as ListBody).data.map((o) => o.number)).toEqual([
        paid.number,
      ]);
    });

    it('finds an order by number, with or without #, and by email', async () => {
      for (const search of [String(paid.number), `%23${paid.number}`]) {
        const res = await call('get', `/admin/orders?search=${search}`).expect(
          200,
        );
        expect((res.body as ListBody).data.map((o) => o.number)).toEqual([
          paid.number,
        ]);
      }
      const byEmail = await call(
        'get',
        '/admin/orders?search=CUSTOMER.orders',
      ).expect(200);
      expect((byEmail.body as ListBody).meta.total).toBe(2);
      const none = await call('get', '/admin/orders?search=nobody').expect(200);
      expect((none.body as ListBody).data).toEqual([]);
    });

    it('filters by day, the last day included', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await call(
        'get',
        `/admin/orders?from=${today}&to=${today}`,
      ).expect(200);
      expect((res.body as ListBody).meta.total).toBe(2);
      const past = await call('get', '/admin/orders?to=2020-01-01').expect(200);
      expect((past.body as ListBody).meta.total).toBe(0);
    });

    it('pages through the list', async () => {
      const res = await call('get', '/admin/orders?limit=1&page=2').expect(200);
      const body = res.body as ListBody;
      expect(body.data.map((o) => o.number)).toEqual([paid.number]);
      expect(body.meta.totalPages).toBe(2);
    });

    it('refuses filters that make no sense', async () => {
      await call('get', '/admin/orders?status=SHIPPING').expect(422);
      await call('get', '/admin/orders?from=2026-02-31').expect(422);
      await call('get', '/admin/orders?from=yesterday').expect(422);
      const range = await call(
        'get',
        '/admin/orders?from=2026-12-15&to=2026-12-01',
      ).expect(422);
      expect((range.body as OrderBody).details?.[0]?.field).toBe('from');
    });

    it('shows one order in full', async () => {
      const res = await call('get', `/admin/orders/${paid.id}`).expect(200);
      const order = (res.body as OrderBody).data;
      expect(order).toMatchObject({
        number: paid.number,
        status: 'PAID',
        couponCode: 'WELCOME10',
        allowedStatuses: ['PROCESSING', 'CANCELLED'],
      });
      expect(order.items).toEqual([
        expect.objectContaining({ sku: `ADM-${n - 1}`, quantity: 2 }),
      ]);
      expect(order.payments).toEqual([
        expect.objectContaining({ status: 'CAPTURED', providerRef: paid.ref }),
      ]);
      expect(order.payments[0]).not.toHaveProperty('rawEvent');
      expect(order.history.map((h) => h.status)).toContain('PAID');
    });

    it('answers 404 for an order that is not there, 400 for a bad id', async () => {
      await call(
        'get',
        '/admin/orders/00000000-0000-4000-8000-0000000000ff',
      ).expect(404);
      await call('get', '/admin/orders/not-an-id').expect(400);
    });
  });

  describe('moving an order along', () => {
    let order: Placed;

    beforeAll(async () => {
      order = await placeOrder(2, 'WELCOME10');
    });

    it('does not move an order that is not paid, except to cancel it', async () => {
      const res = await setStatus(order, { status: 'PROCESSING' }).expect(422);
      expect((res.body as OrderBody).error).toBe('INVALID_STATUS_TRANSITION');
    });

    it('does not let staff mark an order paid or refunded', async () => {
      for (const status of ['PAID', 'REFUNDED']) {
        const res = await setStatus(order, { status }).expect(422);
        expect((res.body as OrderBody).message).toMatch(/payment/);
      }
      const now = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(now.status).toBe('PENDING_PAYMENT');
    });

    it('refuses a body that is not valid', async () => {
      await setStatus(order, {}).expect(422);
      await setStatus(order, { status: 'DONE' }).expect(422);
      await setStatus(order, { status: 'CANCELLED', extra: 1 }).expect(422);
      await setStatus(order, { status: 'CANCELLED', note: '   ' }).expect(422);
    });

    it('goes from paid to delivered, step by step', async () => {
      await pay(order);

      const processing = await setStatus(order, {
        status: 'PROCESSING',
        note: 'Packing now',
      }).expect(200);
      expect((processing.body as OrderBody).data).toMatchObject({
        status: 'PROCESSING',
        allowedStatuses: ['SHIPPED', 'CANCELLED'],
      });

      // Shipping needs the carrier and the tracking number.
      const missing = await setStatus(order, { status: 'SHIPPED' }).expect(422);
      expect((missing.body as OrderBody).details?.[0]?.field).toBe('carrier');
      await setStatus(order, { status: 'SHIPPED', carrier: 'DHL' }).expect(422);
      expect(
        (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
          .status,
      ).toBe('PROCESSING');

      const shipped = await setStatus(order, {
        status: 'SHIPPED',
        carrier: ' DHL ',
        trackingNumber: 'JD0146000',
      }).expect(200);
      expect((shipped.body as OrderBody).data).toMatchObject({
        status: 'SHIPPED',
        carrier: 'DHL',
        trackingNumber: 'JD0146000',
        allowedStatuses: ['DELIVERED'],
      });

      // The customer sees where the parcel is, from the tracking route.
      const tracked = await http()
        .get(
          `/api/v1/track-order?number=${order.number}&email=customer.orders@example.com`,
        )
        .expect(200);
      expect((tracked.body as OrderBody).data).toMatchObject({
        status: 'SHIPPED',
        carrier: 'DHL',
        trackingNumber: 'JD0146000',
      });

      // A parcel that is on its way cannot be cancelled any more.
      await setStatus(order, { status: 'CANCELLED' }).expect(422);

      const delivered = await setStatus(order, {
        status: 'DELIVERED',
      }).expect(200);
      const detail = (delivered.body as OrderBody).data;
      expect(detail.allowedStatuses).toEqual([]);
      expect(detail.history.map((h) => [h.status, h.note])).toEqual([
        ['PENDING_PAYMENT', null],
        ['PAID', 'Payment received'],
        ['PROCESSING', 'Packing now'],
        ['SHIPPED', 'Order shipped'],
        ['DELIVERED', 'Order delivered'],
      ]);
      // Nothing came back: the goods were sold.
      expect(await stockOf(order.variantId)).toBe(3);
    });

    it('does not repeat or undo a step, and nothing leaves DELIVERED', async () => {
      await setStatus(order, { status: 'DELIVERED' }).expect(422);
      await setStatus(order, { status: 'PROCESSING' }).expect(422);
      await setStatus(order, { status: 'CANCELLED' }).expect(422);
    });

    it('does not accept shipping details for another status', async () => {
      const other = await placeOrder(1);
      await pay(other);
      const res = await setStatus(other, {
        status: 'PROCESSING',
        trackingNumber: 'JD01',
      }).expect(422);
      expect((res.body as OrderBody).details?.[0]?.field).toBe(
        'trackingNumber',
      );
    });
  });

  describe('cancelling an order that is not paid', () => {
    it('stops the payment, returns the stock and keeps the note', async () => {
      const order = await placeOrder(2);
      expect(await stockOf(order.variantId)).toBe(3);

      const res = await setStatus(order, {
        status: 'CANCELLED',
        note: 'Customer asked by phone',
      }).expect(200);
      const detail = (res.body as OrderBody).data;
      expect(detail).toMatchObject({ status: 'CANCELLED', needsRefund: false });
      expect(detail.history.at(-1)).toEqual(
        expect.objectContaining({
          status: 'CANCELLED',
          note: 'Customer asked by phone',
        }),
      );
      expect(fake.cancelled).toContain(order.ref);
      expect(await stockOf(order.variantId)).toBe(5);
      expect(detail.payments[0]!.status).toBe('FAILED');

      const movements = await prisma.stockMovement.findMany({
        where: { orderId: order.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(movements.map((m) => [m.type, m.quantity])).toEqual([
        ['SALE', -2],
        ['RESERVATION_RELEASE', 2],
      ]);
    });

    it('leaves the order alone when the customer is paying right now', async () => {
      const order = await placeOrder(1);
      fake.cancelFails = 'succeeded';
      try {
        const res = await setStatus(order, { status: 'CANCELLED' }).expect(409);
        expect((res.body as OrderBody).error).toBe('PAYMENT_IN_PROGRESS');
      } finally {
        fake.cancelFails = null;
      }
      const now = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(now.status).toBe('PENDING_PAYMENT');
      expect(await stockOf(order.variantId)).toBe(4);
    });
  });

  describe('cancelling an order that is paid', () => {
    it('returns the stock and the coupon, and asks for a refund', async () => {
      const coupon = () =>
        prisma.coupon.findUniqueOrThrow({ where: { code: 'WELCOME10' } });
      const before = (await coupon()).usedCount;
      const order = await placeOrder(2, 'WELCOME10');
      await pay(order);
      expect((await coupon()).usedCount).toBe(before + 1);
      expect(await stockOf(order.variantId)).toBe(3);

      const res = await setStatus(
        order,
        { status: 'CANCELLED', note: 'Out of stock at the warehouse' },
        'MANAGER',
      ).expect(200);
      const detail = (res.body as OrderBody).data;
      expect(detail).toMatchObject({ status: 'CANCELLED', needsRefund: true });
      // The money stays captured until it is refunded in Stripe.
      expect(detail.payments[0]!.status).toBe('CAPTURED');

      expect(await stockOf(order.variantId)).toBe(5);
      expect((await coupon()).usedCount).toBe(before);
      // The movement is a return, and says who did it.
      const movement = await prisma.stockMovement.findFirstOrThrow({
        where: { orderId: order.id, type: 'RETURN' },
      });
      expect(movement).toMatchObject({
        quantity: 2,
        userId: userIds.MANAGER,
      });

      // The list flags it, so staff can find what is still to be refunded.
      const list = await call('get', '/admin/orders?status=CANCELLED').expect(
        200,
      );
      expect(
        (list.body as ListBody).data.find((o) => o.id === order.id),
      ).toMatchObject({ needsRefund: true });

      // When the refund arrives, the payment is refunded and the order stays
      // cancelled (it must not become REFUNDED, the goods never left).
      await webhook(
        refundEvent(order.ref, {
          amount: order.totalCents,
          refunded: order.totalCents,
        }),
      );
      const after = (
        (await call('get', `/admin/orders/${order.id}`).expect(200))
          .body as OrderBody
      ).data;
      expect(after).toMatchObject({ status: 'CANCELLED', needsRefund: false });
      expect(after.payments[0]!.status).toBe('REFUNDED');
    });

    it('also cancels an order that is being prepared', async () => {
      const order = await placeOrder(1);
      await pay(order);
      await setStatus(order, { status: 'PROCESSING' }).expect(200);
      await setStatus(order, { status: 'CANCELLED' }).expect(200);
      expect(await stockOf(order.variantId)).toBe(5);
    });

    it('returns the stock only once when two staff cancel at the same time', async () => {
      const order = await placeOrder(2);
      await pay(order);
      const results = await Promise.all([
        setStatus(order, { status: 'CANCELLED' }),
        setStatus(order, { status: 'CANCELLED' }),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 422,
      ]);
      expect(await stockOf(order.variantId)).toBe(5);
      const movements = await prisma.stockMovement.count({
        where: { orderId: order.id, type: 'RETURN' },
      });
      expect(movements).toBe(1);
    });
  });
});
