import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: Record<string, unknown> & { guestToken: string };
  error?: string;
}

// Real PostgreSQL: the quote reads the cart, the coupon and the settings.
describe('Checkout quote (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let variantId: string;
  let token: string;

  function post(path: string, body: object, guest?: string) {
    const req = request(app.getHttpServer()).post(`/api/v1${path}`);
    if (guest) req.set('X-Cart-Token', guest);
    return req.send(body);
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    const category = await prisma.category.create({
      data: { name: 'Incense', slug: 'incense' },
    });
    const product = await prisma.product.create({
      data: {
        title: 'White Sage',
        slug: 'white-sage',
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: 'SAGE-50',
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    variantId = product.variants[0]!.id;

    await prisma.coupon.create({
      data: { code: 'WELCOME10', type: 'PERCENT', value: 10 },
    });
    await prisma.setting.createMany({
      data: [
        { key: 'shipping', value: { flatRateCents: 500, freeOverCents: null } },
        { key: 'tax', value: { rateBasisPoints: 2200 } },
      ],
    });

    const added = await post('/cart/items', { variantId, quantity: 2 }).expect(
      201,
    );
    token = (added.body as Body).data.guestToken;
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  it('prices a guest cart with a coupon, shipping and tax', async () => {
    const res = await post(
      '/checkout/quote',
      { couponCode: ' welcome10 ' },
      token,
    ).expect(200);

    expect((res.body as Body).data).toMatchObject({
      subtotalCents: 2000,
      discountCents: 200,
      shippingCents: 500,
      taxCents: 396,
      totalCents: 2696,
      currency: 'EUR',
      coupon: { code: 'WELCOME10', type: 'PERCENT', value: 10 },
    });
  });

  it('does not count the coupon as used', async () => {
    await post('/coupons/validate', { code: 'WELCOME10' }, token).expect(200);

    const coupon = await prisma.coupon.findUniqueOrThrow({
      where: { code: 'WELCOME10' },
    });
    expect(coupon.usedCount).toBe(0);
  });

  it('refuses an unknown code', async () => {
    const res = await post('/coupons/validate', { code: 'NOPE' }, token).expect(
      422,
    );
    expect((res.body as Body).error).toBe('INVALID_COUPON');
  });

  it('refuses a visitor without a cart', async () => {
    const res = await post('/checkout/quote', {}).expect(400);
    expect((res.body as Body).error).toBe('EMPTY_CART');
  });

  it('refuses a cart with a line that cannot be bought', async () => {
    await prisma.productVariant.update({
      where: { id: variantId },
      data: { stock: 1 },
    });

    const res = await post('/checkout/quote', {}, token).expect(409);
    expect((res.body as Body).error).toBe('OUT_OF_STOCK');
  });
});
