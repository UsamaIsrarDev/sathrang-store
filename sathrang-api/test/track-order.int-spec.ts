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
  data: Record<string, unknown> & {
    guestToken: string;
    accessToken: string;
    order: { number: number };
    status: string;
    history: { status: string }[];
  };
  error?: string;
  message?: string;
}

const address = {
  fullName: 'Gina Guest',
  line1: '9 Secret Lane',
  city: 'Hamburg',
  postalCode: '20095',
  country: 'DE',
};

// Real PostgreSQL. Anyone can ask, so what is shown is small, and a wrong
// email must look exactly like a number that does not exist.
describe('Track an order (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const fake = createFakeStripe();
  let n = 0;

  async function start() {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PaymentGateway)
      .useValue(fake.gateway)
      .compile();
    const instance = moduleRef.createNestApplication<INestApplication<App>>({
      rawBody: true,
    });
    configureApp(instance);
    await instance.init();
    return instance;
  }

  const http = () => request(app.getHttpServer());
  const track = (query: string) => http().get(`/api/v1/track-order?${query}`);

  async function placeOrder(email: string, bearer?: string) {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `Cat ${n}`, slug: `trk-cat-${n}` },
    });
    const product = await prisma.product.create({
      data: {
        title: `Sage ${n}`,
        slug: `trk-sage-${n}`,
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: `TRK-${n}`,
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    const withAuth = <T extends request.Test>(req: T) =>
      bearer ? req.set('Authorization', `Bearer ${bearer}`) : req;
    const added = await withAuth(http().post('/api/v1/cart/items'))
      .send({ variantId: product.variants[0]!.id, quantity: 2 })
      .expect(201);
    const checkout = withAuth(http().post('/api/v1/checkout'));
    if (!bearer) {
      checkout.set('X-Cart-Token', (added.body as Body).data.guestToken);
    }
    const res = await checkout
      .send({
        email,
        shippingAddress: address,
        paymentProvider: 'STRIPE',
      })
      .expect(201);
    const number = (res.body as Body).data.order.number;
    const saved = await prisma.order.findUniqueOrThrow({
      where: { number },
      include: { payments: true },
    });
    return {
      number,
      id: saved.id,
      ref: saved.payments[0]!.providerRef!,
      totalCents: saved.totalCents,
    };
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    app = await start();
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

  describe('a guest who bought without an account', () => {
    let order: Awaited<ReturnType<typeof placeOrder>>;

    beforeAll(async () => {
      order = await placeOrder('Gina.Guest@Example.com');
    });

    it('sees the status and the contents, with no personal data', async () => {
      const res = await track(
        `number=${order.number}&email=gina.guest@example.com`,
      ).expect(200);
      const tracked = (res.body as Body).data;
      expect(tracked).toMatchObject({
        number: order.number,
        status: 'PENDING_PAYMENT',
        currency: 'EUR',
        itemCount: 2,
        items: [{ variantTitle: '50 g', quantity: 2 }],
        carrier: null,
        trackingNumber: null,
      });
      expect(tracked.history.map((h) => h.status)).toEqual(['PENDING_PAYMENT']);
      // Nothing about who or where, nothing to pay with, no internal ids.
      expect(JSON.stringify(res.body)).not.toMatch(
        /Secret Lane|Hamburg|Gina|example\.com|clientSecret|providerRef|TRK-|"id"/,
      );
    });

    it('is not kept by a browser or a proxy', async () => {
      const res = await track(
        `number=${order.number}&email=gina.guest@example.com`,
      ).expect(200);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('ignores the case and the spaces of the email that is typed', async () => {
      await track(
        `number=${order.number}&email=%20GINA.GUEST%40EXAMPLE.COM%20`,
      ).expect(200);
    });

    it('shows the payment and the shipping as they happen', async () => {
      const { payload, header } = fake.sign(
        intentEvent('payment_intent.succeeded', {
          id: order.ref,
          amount: order.totalCents,
        }),
      );
      await http()
        .post('/api/v1/webhooks/stripe')
        .set('Stripe-Signature', header)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);
      let res = await track(
        `number=${order.number}&email=gina.guest@example.com`,
      ).expect(200);
      expect((res.body as Body).data.status).toBe('PAID');

      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'SHIPPED',
          carrier: 'DHL',
          trackingNumber: 'JD0146000012345',
        },
      });
      res = await track(
        `number=${order.number}&email=gina.guest@example.com`,
      ).expect(200);
      expect((res.body as Body).data).toMatchObject({
        status: 'SHIPPED',
        carrier: 'DHL',
        trackingNumber: 'JD0146000012345',
      });
    });
  });

  describe('a customer’s order', () => {
    it('can be tracked too, without logging in', async () => {
      const registered = await http()
        .post('/api/v1/auth/register')
        .send({
          email: 'carl.customer@example.com',
          password: 'Sup3r-secret-pass',
          firstName: 'Carl',
          lastName: 'Customer',
        })
        .expect(201);
      const order = await placeOrder(
        'carl.customer@example.com',
        (registered.body as Body).data.accessToken,
      );
      await track(
        `number=${order.number}&email=carl.customer@example.com`,
      ).expect(200);
    });
  });

  describe('a wrong guess', () => {
    it('answers the same for a wrong email and for a number that does not exist', async () => {
      const real = (await prisma.order.findFirstOrThrow()).number;
      const wrongEmail = await track(
        `number=${real}&email=someone.else@example.com`,
      ).expect(404);
      const noSuchOrder = await track(
        'number=999999&email=gina.guest@example.com',
      ).expect(404);

      const strip = (body: Body & { requestId?: string }) => {
        const { requestId: _requestId, ...rest } = body;
        return rest;
      };
      expect(strip(wrongEmail.body as Body)).toEqual(
        strip(noSuchOrder.body as Body),
      );
    });
  });

  // Its own app, because the route allows 10 requests a minute per visitor.
  describe('a request that is not valid', () => {
    let fresh: INestApplication<App>;
    const ask = (query: string) =>
      request(fresh.getHttpServer()).get(`/api/v1/track-order?${query}`);

    beforeAll(async () => {
      fresh = await start();
    });

    afterAll(async () => {
      await fresh.close();
    });

    it('does not accept a number alone, or an email that is not one', async () => {
      await ask('number=1').expect(422);
      await ask('email=gina.guest@example.com').expect(422);
      await ask('number=1&email=not-an-email').expect(422);
    });

    it('does not accept a number that is not a whole, usable number', async () => {
      await ask('number=abc&email=gina.guest@example.com').expect(422);
      await ask('number=0&email=gina.guest@example.com').expect(422);
      await ask('number=1.5&email=gina.guest@example.com').expect(422);
      await ask('number=99999999999&email=gina.guest@example.com').expect(422);
    });

    it('does not accept unknown query fields', async () => {
      await ask('number=1&email=gina.guest@example.com&role=ADMIN').expect(422);
    });
  });

  describe('the rate limit', () => {
    it('stops a visitor who keeps guessing', async () => {
      // A new app has its own counters, so the tests above do not count.
      const limited = await start();
      try {
        const ask = () =>
          request(limited.getHttpServer()).get(
            '/api/v1/track-order?number=1&email=guess@example.com',
          );
        const statuses: number[] = [];
        for (let i = 0; i < 12; i += 1) statuses.push((await ask()).status);
        expect(statuses.slice(0, 10)).toEqual(Array(10).fill(404));
        expect(statuses.slice(10)).toEqual([429, 429]);
      } finally {
        await limited.close();
      }
    });
  });
});
