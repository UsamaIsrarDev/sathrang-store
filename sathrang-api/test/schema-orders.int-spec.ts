import type { PrismaClient } from '../src/generated/prisma/client';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

// The order tables promise rules that Prisma cannot express (the money CHECKs)
// and delete rules that protect the sales records. A migration that breaks one
// must fail here.
describe('Order tables (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await prisma.stockMovement.deleteMany();
    await prisma.order.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.user.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
  });

  let n = 0;
  const address = {
    fullName: 'Anna Owner',
    line1: '1 Main Street',
    city: 'Berlin',
    postalCode: '10115',
    country: 'DE',
  };

  /** 2 x 500 = 1000, minus 100 discount, plus 300 shipping and 171 tax. */
  function orderData(change: Record<string, unknown> = {}) {
    return {
      email: 'anna@example.com',
      currency: 'EUR',
      subtotalCents: 1000,
      discountCents: 100,
      shippingCents: 300,
      taxCents: 171,
      totalCents: 1371,
      shippingAddress: address,
      billingAddress: address,
      ...change,
    };
  }

  async function makeVariant() {
    n += 1;
    const category = await prisma.category.create({
      data: { name: `C${n}`, slug: `c-${n}` },
    });
    const product = await prisma.product.create({
      data: { title: `P${n}`, slug: `p-${n}`, categoryId: category.id },
    });
    return prisma.productVariant.create({
      data: { productId: product.id, sku: `SKU-${n}`, priceCents: 500 },
    });
  }

  async function makeUser() {
    n += 1;
    return prisma.user.create({
      data: {
        email: `user${n}@example.com`,
        passwordHash: 'x',
        firstName: 'Anna',
        lastName: 'Owner',
      },
    });
  }

  describe('hand-written CHECK constraints', () => {
    it('accepts an order whose total adds up', async () => {
      const order = await prisma.order.create({ data: orderData() });

      expect(order.status).toBe('PENDING_PAYMENT');
      expect(order.userId).toBeNull();
    });

    it('refuses a total that does not add up', async () => {
      await expect(
        prisma.order.create({ data: orderData({ totalCents: 1372 }) }),
      ).rejects.toThrow(/order_money_valid/);
    });

    it('refuses a negative amount and a discount above the subtotal', async () => {
      await expect(
        prisma.order.create({
          data: orderData({ shippingCents: -300, totalCents: 771 }),
        }),
      ).rejects.toThrow(/order_money_valid/);
      await expect(
        prisma.order.create({
          data: orderData({
            discountCents: 1100,
            totalCents: 371,
          }),
        }),
      ).rejects.toThrow(/order_money_valid/);
    });

    it('refuses an item whose total is not price times quantity', async () => {
      const order = await prisma.order.create({ data: orderData() });
      const item = {
        orderId: order.id,
        productTitle: 'Sage',
        variantTitle: '50g',
        sku: 'SAGE-50',
        unitPriceCents: 500,
        quantity: 2,
      };

      await expect(
        prisma.orderItem.create({ data: { ...item, totalCents: 999 } }),
      ).rejects.toThrow(/order_item_valid/);
      await expect(
        prisma.orderItem.create({
          data: { ...item, quantity: 0, totalCents: 0 },
        }),
      ).rejects.toThrow(/order_item_valid/);
      await prisma.orderItem.create({ data: { ...item, totalCents: 1000 } });
    });

    it('refuses a negative payment amount', async () => {
      const order = await prisma.order.create({ data: orderData() });

      await expect(
        prisma.payment.create({
          data: {
            orderId: order.id,
            provider: 'STRIPE',
            amountCents: -1,
            currency: 'EUR',
          },
        }),
      ).rejects.toThrow(/payment_amount_valid/);
    });
  });

  describe('numbers and uniqueness', () => {
    it('gives every order the next number', async () => {
      const first = await prisma.order.create({ data: orderData() });
      const second = await prisma.order.create({ data: orderData() });

      expect(second.number).toBe(first.number + 1);
    });

    it('stores one payment per provider reference, so a repeated webhook is harmless', async () => {
      const order = await prisma.order.create({ data: orderData() });
      const payment = {
        orderId: order.id,
        provider: 'STRIPE' as const,
        amountCents: 1371,
        currency: 'EUR',
        providerRef: 'pi_123',
      };

      await prisma.payment.create({ data: payment });

      await expect(
        prisma.payment.create({ data: payment }),
      ).rejects.toMatchObject({ code: 'P2002' });
      // The same id at another provider is a different payment.
      await prisma.payment.create({
        data: { ...payment, provider: 'PAYPAL' },
      });
      // Payments that have no reference yet never clash.
      await prisma.payment.create({
        data: { ...payment, providerRef: undefined },
      });
      await prisma.payment.create({
        data: { ...payment, providerRef: undefined },
      });
    });
  });

  describe('deleting things that orders point to', () => {
    it('keeps the order when its user is deleted', async () => {
      const user = await makeUser();
      const order = await prisma.order.create({
        data: orderData({ userId: user.id }),
      });

      await prisma.user.delete({ where: { id: user.id } });

      const kept = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(kept.userId).toBeNull();
    });

    it('refuses to delete a coupon that an order used', async () => {
      const coupon = await prisma.coupon.create({
        data: { code: 'WELCOME10', type: 'PERCENT', value: 10 },
      });
      await prisma.order.create({ data: orderData({ couponId: coupon.id }) });

      await expect(
        prisma.coupon.delete({ where: { id: coupon.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('keeps the item snapshot when its variant is removed', async () => {
      const variant = await makeVariant();
      const order = await prisma.order.create({ data: orderData() });
      const item = await prisma.orderItem.create({
        data: {
          orderId: order.id,
          variantId: variant.id,
          productTitle: 'Sage',
          variantTitle: '50g',
          sku: 'SAGE-50',
          unitPriceCents: 500,
          quantity: 2,
          totalCents: 1000,
        },
      });

      await prisma.productVariant.delete({ where: { id: variant.id } });

      const kept = await prisma.orderItem.findUniqueOrThrow({
        where: { id: item.id },
      });
      expect(kept.variantId).toBeNull();
      expect(kept.sku).toBe('SAGE-50');
    });

    it('deletes items, payments and history with their order, unless stock moved for it', async () => {
      const order = await prisma.order.create({
        data: orderData({
          statusHistory: { create: { status: 'PENDING_PAYMENT' } },
          payments: {
            create: {
              provider: 'STRIPE',
              amountCents: 1371,
              currency: 'EUR',
            },
          },
        }),
      });
      await prisma.order.delete({ where: { id: order.id } });
      expect(await prisma.payment.count()).toBe(0);
      expect(await prisma.orderStatusHistory.count()).toBe(0);

      const variant = await makeVariant();
      const sold = await prisma.order.create({ data: orderData() });
      await prisma.stockMovement.create({
        data: {
          variantId: variant.id,
          type: 'SALE',
          quantity: -2,
          orderId: sold.id,
        },
      });

      await expect(
        prisma.order.delete({ where: { id: sold.id } }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });
});
