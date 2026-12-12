import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { brands, categories, products } from './seed-data';

/**
 * Loads sample data for development: `pnpm prisma db seed`.
 *
 * Safe to run more than once. Every row is looked up by its unique key (email,
 * slug or SKU) and only created when missing. Existing rows are never
 * changed, so edits made through the admin area survive a second run.
 */

const MIN_PASSWORD_LENGTH = 12;

function readAdminCredentials(): { email: string; password: string } {
  const email = process.env['SEED_ADMIN_EMAIL']?.trim().toLowerCase();
  const password = process.env['SEED_ADMIN_PASSWORD'];

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error(
      'Set SEED_ADMIN_EMAIL in .env to the email of the first admin user.',
    );
  }
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    // The password itself is never printed.
    throw new Error(
      `Set SEED_ADMIN_PASSWORD in .env (at least ${MIN_PASSWORD_LENGTH} characters).`,
    );
  }
  return { email, password };
}

async function seedAdmin(prisma: PrismaClient): Promise<void> {
  const { email, password } = readAdminCredentials();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email}: already exists, left unchanged`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      // argon2id with the library defaults (OWASP minimum parameters).
      passwordHash: await hash(password),
      firstName: 'Sathrang',
      lastName: 'Admin',
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`Admin ${email}: created`);
}

async function seedBrands(prisma: PrismaClient): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const brand of brands) {
    const row = await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: {},
      create: brand,
    });
    ids.set(brand.slug, row.id);
  }
  console.log(`Brands: ${brands.length} checked`);
  return ids;
}

async function seedCategories(
  prisma: PrismaClient,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  // The list has parents first, so a parent's id is known when its children come.
  for (const { parentSlug, ...category } of categories) {
    let parentId: string | undefined;
    if (parentSlug) {
      parentId = ids.get(parentSlug);
      if (!parentId) {
        throw new Error(
          `Category ${category.slug}: parent ${parentSlug} must be listed before it`,
        );
      }
    }
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: { ...category, parentId },
    });
    ids.set(category.slug, row.id);
  }
  console.log(`Categories: ${categories.length} checked`);
  return ids;
}

async function seedProducts(
  prisma: PrismaClient,
  brandIds: Map<string, string>,
  categoryIds: Map<string, string>,
): Promise<void> {
  for (const seed of products) {
    const categoryId = categoryIds.get(seed.categorySlug);
    if (!categoryId) {
      throw new Error(`Product ${seed.slug}: unknown category`);
    }
    const brandId = seed.brandSlug ? brandIds.get(seed.brandSlug) : undefined;
    if (seed.brandSlug && !brandId) {
      throw new Error(`Product ${seed.slug}: unknown brand`);
    }

    const product = await prisma.product.upsert({
      where: { slug: seed.slug },
      update: {},
      create: {
        slug: seed.slug,
        title: seed.title,
        description: seed.description,
        origin: seed.origin,
        status: seed.status,
        isFeatured: seed.isFeatured,
        isNew: seed.isNew,
        brandId,
        categoryId,
      },
    });

    // Images have no unique key, so they are only added to a product without any.
    if (
      (await prisma.productImage.count({
        where: { productId: product.id },
      })) === 0
    ) {
      await prisma.productImage.createMany({
        data: seed.images.map((image, position) => ({
          ...image,
          position,
          productId: product.id,
        })),
      });
    }

    for (const [position, variant] of seed.variants.entries()) {
      if (
        await prisma.productVariant.findUnique({ where: { sku: variant.sku } })
      ) {
        continue;
      }
      // The variant and its first stock movement are created together.
      await prisma.$transaction(async (tx) => {
        const row = await tx.productVariant.create({
          data: { ...variant, position, productId: product.id },
        });
        if (variant.stock > 0) {
          await tx.stockMovement.create({
            data: {
              variantId: row.id,
              type: 'PURCHASE',
              quantity: variant.stock,
              note: 'Initial stock (seed)',
            },
          });
        }
      });
    }
  }
  console.log(`Products: ${products.length} checked`);
}

async function main(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env first.',
    );
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await seedAdmin(prisma);
    const brandIds = await seedBrands(prisma);
    const categoryIds = await seedCategories(prisma);
    await seedProducts(prisma, brandIds, categoryIds);
    console.log('Seed finished.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
