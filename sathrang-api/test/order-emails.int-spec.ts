import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import {
  MailService,
  type PlainTextMail,
} from '../src/modules/mail/mail.service';
import { PaymentGateway } from '../src/modules/payments/payment-gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { createFakeStripe, intentEvent } from './helpers/fake-stripe';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

type Role = 'CUSTOMER' | 'ADMIN';

interface Body {
  data: { accessToken: string; order: { number: number } };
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
  ref: string;
  totalCents: number;
}

// Real PostgreSQL. The emails an order sends: confirmation when it is paid,
// shipping news, and a corrected tracking number. The queue is off here
// (REDIS_URL is empty in setup-env.ts), so each email is sent when it is asked
// for and a fake mail service keeps them. The queue has its own test.
// This file places 7 orders (checkout allows 10 a minute).
describe('Order emails (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const fake = createFakeStripe();
  const tokens = {} as Record<Role, string>;
  const customerEmail = 'customer.mail@example.com';
  const sent: PlainTextMail[] = [];
  const send = jest.fn<Promise<void>, [PlainTextMail]>();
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
    const email = `${role.toLowerCase()}.mail@example.com`;
    const password = 'Sup3r-secret-pass';
    await http()
      .post('/api/v1/auth/register')
      .send({ email, password, firstName: role, lastName: 'Person' })
      .expect(201);
    await prisma.user.update({ where: { email }, data: { role } });
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    tokens[role] = (res.body as Body).data.accessToken;
  }

  async function placeOrder(): Promise<Placed> {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `mail-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Cedar ${n}`,
        slug: `mail-cedar-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `MAIL-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    await call('post', '/cart/items', 'CUSTOMER')
      .send({ variantId: product.variants[0]!.id, quantity: 2 })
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

  const setStatus = (order: Placed, body: object) =>
    call('patch', `/admin/orders/${order.id}/status`).send(body);

  const correct = (order: Placed, body: object) =>
    call('patch', `/admin/orders/${order.id}/tracking`).send(body);

  const shipOrder = async (order: Placed) => {
    await setStatus(order, { status: 'PROCESSING' }).expect(200);
    await setStatus(order, {
      status: 'SHIPPED',
      carrier: 'DHL',
      trackingNumber: 'JD01',
    }).expect(200);
  };

  /** The emails about one order, newest last. */
  const about = (order: Placed) =>
    sent.filter(
      (mail) =>
        mail.subject.includes(`#${order.number} `) ||
        mail.subject.endsWith(`#${order.number}`),
    );

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PaymentGateway)
      .useValue(fake.gateway)
      .overrideProvider(MailService)
      .useValue({ send })
      .compile();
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
    for (const role of ['CUSTOMER', 'ADMIN'] as const) {
      await register(role);
    }
  });

  beforeEach(() => {
    sent.length = 0;
    send.mockReset();
    send.mockImplementation((mail) => {
      sent.push(mail);
      return Promise.resolve();
    });
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  describe('when an order is paid', () => {
    it('confirms it to the customer, once, however often Stripe repeats the event', async () => {
      const order = await placeOrder();
      expect(about(order)).toHaveLength(0);

      await pay(order);
      await pay(order);

      const mails = about(order);
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({
        to: customerEmail,
        subject: `Your Sathrang order #${order.number} is confirmed`,
      });
      expect(mails[0]!.text).toContain('2 x Cedar');
      expect(mails[0]!.text).toContain('Anna Owner');
      expect(mails[0]!.text).toContain(
        `Total: €${(order.totalCents / 100).toFixed(2)}`,
      );
    });

    it('sends nothing for a payment that failed, or for an amount that does not match', async () => {
      const failed = await placeOrder();
      await webhook(
        intentEvent('payment_intent.payment_failed', {
          id: failed.ref,
          amount: failed.totalCents,
        }),
      );
      const wrong = await placeOrder();
      await webhook(
        intentEvent('payment_intent.succeeded', {
          id: wrong.ref,
          amount: wrong.totalCents - 1,
        }),
      );
      expect(sent).toHaveLength(0);
    });

    it('still answers 200 and marks the order paid when the mail server is down', async () => {
      send.mockRejectedValue(new Error('SMTP down'));
      const order = await placeOrder();
      await pay(order);
      const stored = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(stored.status).toBe('PAID');
    });
  });

  describe('when staff ship an order', () => {
    let order: Placed;

    beforeAll(async () => {
      order = await placeOrder();
      sent.length = 0;
    });

    it('does not mail for a step before shipping', async () => {
      await pay(order);
      sent.length = 0;
      await setStatus(order, { status: 'PROCESSING' }).expect(200);
      expect(sent).toHaveLength(0);
    });

    it('tells the customer, with the carrier and tracking number', async () => {
      await setStatus(order, {
        status: 'SHIPPED',
        carrier: 'DHL',
        trackingNumber: 'JD01',
      }).expect(200);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        to: customerEmail,
        subject: `Your Sathrang order #${order.number} has shipped`,
      });
      expect(sent[0]!.text).toContain('Carrier: DHL');
      expect(sent[0]!.text).toContain('Tracking number: JD01');
    });

    it('does not mail again when the order is delivered', async () => {
      sent.length = 0;
      await setStatus(order, { status: 'DELIVERED' }).expect(200);
      expect(sent).toHaveLength(0);
    });
  });

  describe('when staff correct the tracking', () => {
    let order: Placed;

    beforeAll(async () => {
      order = await placeOrder();
      await pay(order);
      await shipOrder(order);
    });

    it('sends the new details, and the old ones are not in it', async () => {
      sent.length = 0;
      await correct(order, { trackingNumber: 'JD02' }).expect(200);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        to: customerEmail,
        subject: `New tracking details for order #${order.number}`,
      });
      expect(sent[0]!.text).toContain('Tracking number: JD02');
      expect(sent[0]!.text).not.toContain('JD01');
    });

    it('sends one email for each correction', async () => {
      sent.length = 0;
      await correct(order, { trackingNumber: 'JD03' }).expect(200);
      await correct(order, { carrier: 'UPS' }).expect(200);
      expect(sent.map((mail) => mail.text)).toEqual([
        expect.stringContaining('JD03'),
        expect.stringContaining('Carrier: UPS'),
      ]);
    });

    it('sends nothing when the correction is refused', async () => {
      sent.length = 0;
      await correct(order, { carrier: 'UPS', trackingNumber: 'JD03' }).expect(
        422,
      );
      await correct(order, {}).expect(422);
      expect(sent).toHaveLength(0);
    });

    it('still answers 200 when the mail server is down', async () => {
      send.mockRejectedValue(new Error('SMTP down'));
      await correct(order, { trackingNumber: 'JD04' }).expect(200);
      const stored = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(stored.trackingNumber).toBe('JD04');
    });
  });

  describe('when the order is not paid', () => {
    it('does not mail for an order that staff cancel before payment', async () => {
      const order = await placeOrder();
      await setStatus(order, { status: 'CANCELLED' }).expect(200);
      expect(sent).toHaveLength(0);
    });
  });
});
