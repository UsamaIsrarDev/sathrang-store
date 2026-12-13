import { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type {
  ListProductsQueryDto,
  ProductSort,
} from './dto/list-products-query.dto';

export interface ProductSearchResult {
  /** Ids of one page, already in the requested order. */
  ids: string[];
  total: number;
}

// The price shown in a list: the cheapest active variant.
const PRICE = Prisma.sql`(
  SELECT MIN(v."priceCents") FROM "ProductVariant" v
  WHERE v."productId" = p."id" AND v."isActive"
)`;

// Every order ends with the id, so that products with equal values cannot move
// between two pages.
const ORDER_BY: Record<ProductSort, Prisma.Sql> = {
  '-createdAt': Prisma.sql`p."createdAt" DESC, p."id"`,
  price: Prisma.sql`${PRICE} ASC, p."id"`,
  '-price': Prisma.sql`${PRICE} DESC, p."id"`,
  title: Prisma.sql`LOWER(p."title") ASC, p."id"`,
};

const uuids = (ids: string[]) =>
  Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

/** `%` and `_` typed by a visitor are text, not wildcards. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

function whereClause(
  query: ListProductsQueryDto,
  categoryIds: string[],
): Prisma.Sql {
  // All variant filters must be true for the SAME variant. "In stock under
  // 10 EUR" must not match a cheap sold out size plus an expensive one.
  const variant = [
    Prisma.sql`v."productId" = p."id"`,
    Prisma.sql`v."isActive"`,
  ];
  if (query.minPrice !== undefined) {
    variant.push(Prisma.sql`v."priceCents" >= ${query.minPrice}`);
  }
  if (query.maxPrice !== undefined) {
    variant.push(Prisma.sql`v."priceCents" <= ${query.maxPrice}`);
  }
  if (query.inStock) {
    variant.push(Prisma.sql`v."stock" > 0`);
  }
  if (query.onSale) {
    variant.push(Prisma.sql`v."compareAtCents" > v."priceCents"`);
  }

  const where = [
    Prisma.sql`p."status" = 'PUBLISHED'`,
    Prisma.sql`p."categoryId" IN (${uuids(categoryIds)})`,
    // Also hides a product that has no active variant: it has no price.
    Prisma.sql`EXISTS (SELECT 1 FROM "ProductVariant" v WHERE ${Prisma.join(variant, ' AND ')})`,
  ];
  if (query.brand?.length) {
    where.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "Brand" b
      WHERE b."id" = p."brandId" AND b."isActive"
        AND b."slug" IN (${Prisma.join(query.brand)})
    )`);
  }
  if (query.isFeatured !== undefined) {
    where.push(Prisma.sql`p."isFeatured" = ${query.isFeatured}`);
  }
  if (query.isNew !== undefined) {
    where.push(Prisma.sql`p."isNew" = ${query.isNew}`);
  }
  const search = query.search?.trim();
  if (search) {
    const pattern = containsPattern(search);
    where.push(
      Prisma.sql`(p."title" ILIKE ${pattern} OR p."description" ILIKE ${pattern})`,
    );
  }
  return Prisma.join(where, ' AND ');
}

/**
 * Finds the products of one page. This is SQL because Prisma cannot sort by
 * the cheapest variant. Every value is a bound parameter.
 *
 * `categoryIds` are the categories a visitor may see, and must not be empty.
 */
export async function searchProducts(
  prisma: PrismaService,
  query: ListProductsQueryDto,
  categoryIds: string[],
): Promise<ProductSearchResult> {
  const where = whereClause(query, categoryIds);
  const offset = (query.page - 1) * query.limit;

  const [rows, [count]] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`
      SELECT p."id" FROM "Product" p
      WHERE ${where}
      ORDER BY ${ORDER_BY[query.sort]}
      LIMIT ${query.limit} OFFSET ${offset}`,
    prisma.$queryRaw<{ total: number }[]>`
      SELECT COUNT(*)::int AS total FROM "Product" p WHERE ${where}`,
  ]);

  return { ids: rows.map((row) => row.id), total: count.total };
}
