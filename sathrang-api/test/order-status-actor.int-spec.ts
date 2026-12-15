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

interface Actor {
  id: string;
  email: string;
  name: string;
}

interface Entry {
  status: string;
  note: string | null;
  actor: Actor | null;
}

interface AdminBody {
  data: {
    status: string;
    needsRefund: boolean;
    history: Entry[];
  };
}

interface CustomerBody {
  data: { status: string; history: { status: string }[] };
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
  number: number;
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. Every status change keeps who made it: staff, the customer,
// or nobody when the system did it. This file places 7 orders (checkout allows
// 10 a minute).
describe('Order status history: who made each change (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let expiry: OrderExpiryService;
  const fake = createFakeStripe();
  const tokens = {} as Record<Role, string>;
  const users = {} as Record<Role, { id: string; email: string }>;
  let n = 0;

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'patch',
    path: string,
    role: Role = 'ADMIN',
  ) =>
    http()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${tokens[role]}`);

  async function register(role: Role): Promise<void> {
    const email = `${role.toLowerCase()}.actor@example.com`;
    const password = 'Sup3r-secret-pass';
    await http()
      .post('/api/v1/auth/register')
      .send({ email, password, firstName: role, lastName: 'Person' })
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
    users[role] = { id: user.id, email };
  }

  async function placeOrder(): Promise<Placed> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `act-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Cedar ${n}`,
        slug: `act-cedar-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `ACT-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0]!.id;
    await call('post', '/cart/items', 'CUSTOMER')
      .send({ variantId, quantity: 1 })
      .expect(201);
    const res = await call('post', '/checkout', 'CUSTOMER')
      .send({ shippingAddress: address, paymentProvider: 'STRIPE' })
      .expect(201);
    const number = (res.body as Body).data.order.number;
    const order = await prisma.order.findUniqueOrThrow({
      where: { number },
      include: { payments: true },
    });
    return {
      id: order.id,
      number,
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

  const setStatus = (order: Placed, body: object, role: Role = 'ADMIN') =>
    call('patch', `/admin/orders/${order.id}/status`, role).send(body);

  const refund = (order: Placed, body: object = {}, role: Role = 'ADMIN') =>
    call('post', `/admin/orders/${order.id}/refund`, role).send(body);

  const staffHistory = async (order: Placed): Promise<Entry[]> =>
    (
      (await call('get', `/admin/orders/${order.id}`).expect(200))
        .body as AdminBody
    ).data.history;

  /** The history as `status by who`, with `system` when nobody made it. */
  const summary = (history: Entry[]) =>
    history.map((h) => `${h.status} by ${h.actor?.email ?? 'system'}`);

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

  describe('an order that goes all the way and is refunded', () => {
    let order: Placed;

    beforeAll(async () => {
      order = await placeOrder();
      await pay(order);
      await setStatus(order, { status: 'PROCESSING' }, 'MANAGER').expect(200);
      await setStatus(order, {
        status: 'SHIPPED',
        carrier: 'DHL',
        trackingNumber: 'JD01',
      }).expect(200);
      await setStatus(order, { status: 'DELIVERED' }).expect(200);
      await refund(order, { note: 'Arrived broken' }).expect(200);
    });

    it('names the staff member for each change and nobody for the system', async () => {
      expect(summary(await staffHistory(order))).toEqual([
        'PENDING_PAYMENT by system',
        'PAID by system',
        `PROCESSING by ${users.MANAGER.email}`,
        `SHIPPED by ${users.ADMIN.email}`,
        `DELIVERED by ${users.ADMIN.email}`,
        `REFUNDED by ${users.ADMIN.email}`,
      ]);
    });

    it('gives the actor an id, an email and a name', async () => {
      const entry = (await staffHistory(order))[2]!;
      expect(entry.actor).toEqual({
        id: users.MANAGER.id,
        email: users.MANAGER.email,
        name: 'MANAGER Person',
      });
    });
  });

  describe('a paid order that staff cancel and an admin refunds', () => {
    let order: Placed;

    beforeAll(async () => {
      order = await placeOrder();
      await pay(order);
      await setStatus(
        order,
        { status: 'CANCELLED', note: 'Sold out' },
        'MANAGER',
      ).expect(200);
    });

    it('records the cancel, and then the refund as its own entry', async () => {
      await refund(order).expect(200);
      const history = await staffHistory(order);
      expect(summary(history)).toEqual([
        'PENDING_PAYMENT by system',
        'PAID by system',
        `CANCELLED by ${users.MANAGER.email}`,
        `CANCELLED by ${users.ADMIN.email}`,
      ]);
      // The refund row says so, and the order did not change status.
      expect(history.at(-1)).toMatchObject({ note: 'Refunded by staff' });
      expect(
        (
          (await call('get', `/admin/orders/${order.id}`).expect(200))
            .body as AdminBody
        ).data,
      ).toMatchObject({ status: 'CANCELLED', needsRefund: false });
    });

    it('shows the customer each status once, with no actor', async () => {
      const res = await call(
        'get',
        `/orders/${order.number}`,
        'CUSTOMER',
      ).expect(200);
      const data = (res.body as CustomerBody).data;
      expect(data.history.map((h) => h.status)).toEqual([
        'PENDING_PAYMENT',
        'PAID',
        'CANCELLED',
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(
        /"actor"|manager\.actor@|admin\.actor@/,
      );

      const tracked = await http()
        .get(
          `/api/v1/track-order?number=${order.number}&email=${users.CUSTOMER.email}`,
        )
        .expect(200);
      expect(
        (tracked.body as CustomerBody).data.history.map((h) => h.status),
      ).toEqual(['PENDING_PAYMENT', 'PAID', 'CANCELLED']);
      expect(JSON.stringify(tracked.body)).not.toMatch(
        /"actor"|manager\.actor@|admin\.actor@/,
      );
    });
  });

  describe('a refund that is pressed twice on a cancelled order', () => {
    it('writes one entry, because the second one finds it already refunded', async () => {
      const order = await placeOrder();
      await pay(order);
      await setStatus(order, { status: 'CANCELLED' }).expect(200);

      const results = await Promise.all([refund(order), refund(order)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);

      const history = await staffHistory(order);
      expect(
        history.filter((h) => h.note === 'Refunded by staff'),
      ).toHaveLength(1);
      expect(history).toHaveLength(4);
    });
  });

  describe('an unpaid order that is cancelled', () => {
    it('names the staff member who cancelled it', async () => {
      const order = await placeOrder();
      await setStatus(order, { status: 'CANCELLED' }, 'MANAGER').expect(200);
      expect(summary(await staffHistory(order))).toEqual([
        'PENDING_PAYMENT by system',
        `CANCELLED by ${users.MANAGER.email}`,
      ]);
    });

    it('names the customer who cancelled their own order', async () => {
      const order = await placeOrder();
      await call('post', `/orders/${order.number}/cancel`, 'CUSTOMER').expect(
        200,
      );
      const history = await staffHistory(order);
      expect(summary(history)).toEqual([
        'PENDING_PAYMENT by system',
        `CANCELLED by ${users.CUSTOMER.email}`,
      ]);
      expect(history[1]!.note).toBe('Cancelled by the customer');
    });

    it('names nobody when the order expired', async () => {
      const order = await placeOrder();
      await prisma.order.update({
        where: { id: order.id },
        data: { placedAt: new Date(Date.now() - 120 * MINUTE) },
      });
      expect(await expiry.expireUnpaid()).toBeGreaterThanOrEqual(1);
      expect(summary(await staffHistory(order))).toEqual([
        'PENDING_PAYMENT by system',
        'CANCELLED by system',
      ]);
    });
  });

  describe('a cancelled order that is refunded in the Stripe dashboard', () => {
    it('records the refund with nobody as the actor', async () => {
      const order = await placeOrder();
      await pay(order);
      await setStatus(order, { status: 'CANCELLED' }).expect(200);

      await webhook(
        refundEvent(order.ref, {
          amount: order.totalCents,
          refunded: order.totalCents,
        }),
      );
      const history = await staffHistory(order);
      expect(summary(history)).toEqual([
        'PENDING_PAYMENT by system',
        'PAID by system',
        `CANCELLED by ${users.ADMIN.email}`,
        'CANCELLED by system',
      ]);
      expect(history.at(-1)!.note).toBe('Payment refunded');

      // Sending it again changes nothing.
      await webhook(
        refundEvent(order.ref, {
          amount: order.totalCents,
          refunded: order.totalCents,
        }),
      );
      expect(await staffHistory(order)).toHaveLength(4);
    });
  });

  describe('when the person is deleted', () => {
    it('keeps the history row and clears who made it', async () => {
      const order = await placeOrder();
      const leaver = await prisma.user.create({
        data: {
          email: 'leaver@example.com',
          passwordHash: 'not-a-real-hash',
          firstName: 'Lee',
          lastName: 'Ver',
          role: 'MANAGER',
        },
      });
      const row = await prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: 'PENDING_PAYMENT',
          note: 'Checked by hand',
          actorId: leaver.id,
        },
      });

      await prisma.user.delete({ where: { id: leaver.id } });

      expect(
        await prisma.orderStatusHistory.findUniqueOrThrow({
          where: { id: row.id },
        }),
      ).toMatchObject({ note: 'Checked by hand', actorId: null });
    });
  });
});
