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
  data: { guestToken: string };
  error?: string;
}

const address = {
  fullName: 'Anna Owner',
  line1: '1 Main Street',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
};

// Requests that arrive together. Each rule below failed in a version without
// its lock or its guarded UPDATE.
describe('Checkout: simultaneous orders (real PostgreSQL)', () => {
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

  /** A new guest cart with one unit. */
  async function guestCart(variantId: string): Promise<string> {
    const res = await http()
      .post('/api/v1/cart/items')
      .send({ variantId, quantity: 1 })
      .expect(201);
    return (res.body as Body).data.guestToken;
  }

  const checkout = (token: string, extra: object = {}) =>
    http()
      .post('/api/v1/checkout')
      .set('X-Cart-Token', token)
      .send({
        email: 'anna@example.com',
        shippingAddress: address,
        paymentProvider: 'STRIPE',
        ...extra,
      });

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

  it('gives the last unit to one of two buyers', async () => {
    const variantId = await makeVariant(1);
    const first = await guestCart(variantId);
    const second = await guestCart(variantId);

    const results = await Promise.all([checkout(first), checkout(second)]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    expect(await stockOf(variantId)).toBe(0);
    expect(
      await prisma.stockMovement.count({ where: { type: 'SALE', variantId } }),
    ).toBe(1);
    // The buyer who lost keeps the line in the cart.
    expect(await prisma.cartItem.count({ where: { variantId } })).toBe(1);
  });

  it('makes one order when the same cart is sent twice', async () => {
    const variantId = await makeVariant(5);
    const token = await guestCart(variantId);

    const results = await Promise.all([checkout(token), checkout(token)]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 400,
    ]);
    expect(await stockOf(variantId)).toBe(4);
  });

  it('gives the last use of a coupon to one order, and the other gives its stock back', async () => {
    await prisma.coupon.create({
      data: { code: 'ONCE', type: 'FIXED', value: 100, maxUses: 1 },
    });
    // Two variants, so the orders do not wait for each other on a stock row
    // and really check the coupon at the same time.
    const firstVariant = await makeVariant(2);
    const secondVariant = await makeVariant(2);
    const first = await guestCart(firstVariant);
    const second = await guestCart(secondVariant);

    const results = await Promise.all([
      checkout(first, { couponCode: 'ONCE' }),
      checkout(second, { couponCode: 'ONCE' }),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 422,
    ]);
    const loser = results.find((r) => r.status === 422)!;
    expect((loser.body as Body).error).toBe('INVALID_COUPON');
    // One unit sold in total. The refused order took none: it was rolled back.
    const stock =
      (await stockOf(firstVariant)) + (await stockOf(secondVariant));
    expect(stock).toBe(3);
    const coupon = await prisma.coupon.findUniqueOrThrow({
      where: { code: 'ONCE' },
    });
    expect(coupon.usedCount).toBe(1);
  });
});
