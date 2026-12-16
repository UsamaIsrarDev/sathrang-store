import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient } from '../src/generated/prisma/client';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Real PostgreSQL. Rows are made with a date in the past and the service is
// told what "now" is, so no test waits for a clock.
describe('Maintenance (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let maintenance: MaintenanceService;
  let userId: string;
  let variantId: string;
  let n = 0;

  const now = new Date('2026-12-17T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);

  async function session(expiresAt: Date, revokedAt?: Date): Promise<string> {
    n += 1;
    const row = await prisma.session.create({
      data: {
        userId,
        familyId: randomUUID(),
        refreshTokenHash: `hash-${n}`,
        expiresAt,
        revokedAt,
      },
    });
    return row.id;
  }

  async function resetToken(expiresAt: Date, usedAt?: Date): Promise<string> {
    n += 1;
    const row = await prisma.passwordResetToken.create({
      data: { userId, tokenHash: `reset-${n}`, expiresAt, usedAt },
    });
    return row.id;
  }

  /**
   * A guest cart. `cartTouched` is when the cart row last changed;
   * `lineTouched` is when each of its lines did.
   */
  async function guestCart(cartTouched: Date, lineTouched: Date[] = []) {
    n += 1;
    const cart = await prisma.cart.create({
      data: {
        guestToken: `g_test_${n}`,
        createdAt: cartTouched,
        updatedAt: cartTouched,
      },
    });
    for (const [i, updatedAt] of lineTouched.entries()) {
      const variant = await prisma.productVariant.create({
        data: {
          productId: (await prisma.product.findFirstOrThrow()).id,
          sku: `MNT-${n}-${i}`,
          title: `Line ${n}-${i}`,
          priceCents: 1000,
          stock: 5,
        },
      });
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          variantId: variant.id,
          quantity: 1,
          createdAt: updatedAt,
          updatedAt,
        },
      });
    }
    return cart.id;
  }

  const exists = async (
    table: 'session' | 'passwordResetToken' | 'cart',
    id: string,
  ) =>
    (await (
      prisma[table] as unknown as {
        count: (args: { where: { id: string } }) => Promise<number>;
      }
    ).count({ where: { id } })) === 1;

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
    maintenance = app.get(MaintenanceService);

    userId = (
      await prisma.user.create({
        data: {
          email: 'maintenance@example.com',
          passwordHash: 'not-a-real-hash',
          firstName: 'Main',
          lastName: 'Tenance',
        },
      })
    ).id;
    const category = await prisma.category.create({
      data: { name: 'Maintenance', slug: 'maintenance' },
    });
    const product = await prisma.product.create({
      data: {
        title: 'Maintenance product',
        slug: 'maintenance-product',
        status: 'PUBLISHED',
        categoryId: category.id,
        variants: {
          create: {
            sku: 'MNT-BASE',
            title: '50 g',
            priceCents: 1000,
            stock: 5,
          },
        },
      },
      include: { variants: true },
    });
    variantId = product.variants[0]!.id;
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  describe('sessions', () => {
    it('deletes sessions that expired more than 7 days ago, kept or not', async () => {
      const old = await session(ago(8 * DAY));
      const oldRetired = await session(ago(8 * DAY), ago(40 * DAY));

      await expect(maintenance.purgeSessions(now)).resolves.toBe(2);

      expect(await exists('session', old)).toBe(false);
      expect(await exists('session', oldRetired)).toBe(false);
    });

    it('keeps a session that expired recently, to detect a replayed token', async () => {
      const recent = await session(ago(6 * DAY));

      await maintenance.purgeSessions(now);

      expect(await exists('session', recent)).toBe(true);
    });

    it('keeps a retired session that has not expired, and a live one', async () => {
      const retired = await session(
        new Date(now.getTime() + 20 * DAY),
        ago(DAY),
      );
      const live = await session(new Date(now.getTime() + 20 * DAY));

      await maintenance.purgeSessions(now);

      expect(await exists('session', retired)).toBe(true);
      expect(await exists('session', live)).toBe(true);
    });
  });

  describe('password reset tokens', () => {
    it('deletes tokens that expired more than a day ago, used or not', async () => {
      const old = await resetToken(ago(2 * DAY));
      const oldUsed = await resetToken(ago(2 * DAY), ago(3 * DAY));

      await expect(maintenance.purgeResetTokens(now)).resolves.toBe(2);

      expect(await exists('passwordResetToken', old)).toBe(false);
      expect(await exists('passwordResetToken', oldUsed)).toBe(false);
    });

    it('keeps a link that expired a few hours ago and one still valid', async () => {
      const recent = await resetToken(ago(2 * HOUR));
      const valid = await resetToken(new Date(now.getTime() + HOUR));
      const usedButNotExpired = await resetToken(
        new Date(now.getTime() + HOUR),
        ago(HOUR),
      );

      await maintenance.purgeResetTokens(now);

      expect(await exists('passwordResetToken', recent)).toBe(true);
      expect(await exists('passwordResetToken', valid)).toBe(true);
      expect(await exists('passwordResetToken', usedButNotExpired)).toBe(true);
    });
  });

  describe('guest carts', () => {
    it('deletes an empty guest cart untouched for 30 days', async () => {
      const id = await guestCart(ago(31 * DAY));

      await expect(maintenance.purgeGuestCarts(now)).resolves.toBe(1);

      expect(await exists('cart', id)).toBe(false);
    });

    it('deletes an old guest cart together with its lines', async () => {
      const id = await guestCart(ago(40 * DAY), [ago(35 * DAY), ago(32 * DAY)]);

      await maintenance.purgeGuestCarts(now);

      expect(await exists('cart', id)).toBe(false);
      expect(await prisma.cartItem.count({ where: { cartId: id } })).toBe(0);
    });

    it('keeps an old cart row whose line was changed recently', async () => {
      // `CartService` changes a line, not the cart row, so this is what a
      // cart in use looks like. Deleting it would empty someone's cart.
      const id = await guestCart(ago(60 * DAY), [ago(50 * DAY), ago(2 * DAY)]);

      await maintenance.purgeGuestCarts(now);

      expect(await exists('cart', id)).toBe(true);
      expect(await prisma.cartItem.count({ where: { cartId: id } })).toBe(2);
    });

    it('keeps a guest cart touched 29 days ago', async () => {
      const id = await guestCart(ago(29 * DAY));

      await maintenance.purgeGuestCarts(now);

      expect(await exists('cart', id)).toBe(true);
    });

    it("never deletes a customer's cart, however old", async () => {
      const cart = await prisma.cart.create({
        data: { userId, createdAt: ago(400 * DAY), updatedAt: ago(400 * DAY) },
      });
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          variantId,
          quantity: 1,
          createdAt: ago(400 * DAY),
          updatedAt: ago(400 * DAY),
        },
      });

      await maintenance.purgeGuestCarts(now);

      expect(await exists('cart', cart.id)).toBe(true);
      expect(await prisma.cartItem.count({ where: { cartId: cart.id } })).toBe(
        1,
      );
      await prisma.cart.delete({ where: { id: cart.id } });
    });
  });

  describe('tick', () => {
    it('cleans everything in one run, and a second run finds nothing', async () => {
      const oldSession = await session(ago(9 * DAY));
      const oldToken = await resetToken(ago(3 * DAY));
      const oldCart = await guestCart(ago(45 * DAY), [ago(45 * DAY)]);

      await maintenance.tick(now);

      expect(await exists('session', oldSession)).toBe(false);
      expect(await exists('passwordResetToken', oldToken)).toBe(false);
      expect(await exists('cart', oldCart)).toBe(false);
      await expect(maintenance.purgeSessions(now)).resolves.toBe(0);
      await expect(maintenance.purgeResetTokens(now)).resolves.toBe(0);
      await expect(maintenance.purgeGuestCarts(now)).resolves.toBe(0);
    });

    it('handles more rows than one batch', async () => {
      const rows = Array.from({ length: 2_300 }, (_, i) => ({
        guestToken: `g_bulk_${i}`,
        createdAt: ago(50 * DAY),
        updatedAt: ago(50 * DAY),
      }));
      await prisma.cart.createMany({ data: rows });

      await expect(maintenance.purgeGuestCarts(now)).resolves.toBe(2_300);
      expect(
        await prisma.cart.count({
          where: { guestToken: { startsWith: 'g_bulk_' } },
        }),
      ).toBe(0);
    });
  });
});
