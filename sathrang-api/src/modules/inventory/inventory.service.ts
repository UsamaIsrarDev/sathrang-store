import { Injectable, NotFoundException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { Paginated } from '../../common/pagination';
import {
  Prisma,
  type ProductStatus,
  type StockMovement,
  type StockMovementType,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AdjustStockDto } from './dto/adjust-stock.dto';
import type { ListInventoryQueryDto } from './dto/list-inventory-query.dto';
import {
  assertAdjustment,
  MAX_STOCK,
  outOfRangeMessage,
} from './inventory-rules';

export interface InventoryItem {
  variantId: string;
  sku: string;
  variantTitle: string;
  productId: string;
  productTitle: string;
  productStatus: ProductStatus;
  stock: number;
  lowStockAt: number;
  isActive: boolean;
  /** An active variant at or below its low-stock level. */
  lowStock: boolean;
}

export interface MovementItem {
  id: string;
  type: StockMovementType;
  quantity: number;
  note: string | null;
  orderId: string | null;
  createdAt: Date;
  user: { id: string; firstName: string; lastName: string } | null;
}

const notFound = () => new NotFoundException('Variant not found');

/** `%` and `_` typed by staff are text, not wildcards. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

function whereClause(query: ListInventoryQueryDto): Prisma.Sql {
  const where = [Prisma.sql`TRUE`];
  if (query.lowStock !== undefined) {
    const low = Prisma.sql`(v."isActive" AND v."stock" <= v."lowStockAt")`;
    where.push(query.lowStock ? low : Prisma.sql`NOT ${low}`);
  }
  if (query.productId) {
    where.push(Prisma.sql`v."productId" = ${query.productId}::uuid`);
  }
  const search = query.search?.trim();
  if (search) {
    const pattern = containsPattern(search);
    where.push(
      Prisma.sql`(v."sku" ILIKE ${pattern} OR v."title" ILIKE ${pattern} OR p."title" ILIKE ${pattern})`,
    );
  }
  return Prisma.join(where, ' AND ');
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /** One row per variant, lowest stock first. */
  async list(query: ListInventoryQueryDto): Promise<Paginated<InventoryItem>> {
    const { page, limit } = query;
    const where = whereClause(query);
    const offset = (page - 1) * limit;

    const [rows, [count]] = await Promise.all([
      this.prisma.$queryRaw<InventoryItem[]>`
        SELECT v."id" AS "variantId", v."sku", v."title" AS "variantTitle",
               p."id" AS "productId", p."title" AS "productTitle",
               p."status" AS "productStatus", v."stock", v."lowStockAt",
               v."isActive",
               (v."isActive" AND v."stock" <= v."lowStockAt") AS "lowStock"
        FROM "ProductVariant" v
        JOIN "Product" p ON p."id" = v."productId"
        WHERE ${where}
        ORDER BY v."stock" ASC, v."sku" ASC, v."id" ASC
        LIMIT ${limit} OFFSET ${offset}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total
        FROM "ProductVariant" v
        JOIN "Product" p ON p."id" = v."productId"
        WHERE ${where}`,
    ]);
    return new Paginated(rows, { page, limit, total: count?.total ?? 0 });
  }

  /**
   * Changes the stock of one variant and writes the movement in the same
   * transaction. The change is one `UPDATE` that only applies when the result
   * stays between 0 and the limit, so two simultaneous removals can never take
   * the stock below 0 (the same rule as an order, see ARCHITECTURE section 4).
   */
  async adjust(
    dto: AdjustStockDto,
    userId: string,
  ): Promise<{ movement: StockMovement; stock: number }> {
    const note = dto.note || null;
    assertAdjustment(dto.type, dto.quantity, note);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<{ stock: number }[]>`
        UPDATE "ProductVariant"
        SET "stock" = "stock" + ${dto.quantity}, "updatedAt" = now()
        WHERE "id" = ${dto.variantId}::uuid
          AND "stock" + ${dto.quantity} BETWEEN 0 AND ${MAX_STOCK}
        RETURNING "stock"`;
      const [row] = updated;
      if (!row) {
        const variant = await tx.productVariant.findUnique({
          where: { id: dto.variantId },
          select: { stock: true },
        });
        if (!variant) throw notFound();
        throw new FieldValidationException(
          'quantity',
          outOfRangeMessage(dto.quantity, variant.stock),
        );
      }
      const movement = await tx.stockMovement.create({
        data: {
          variantId: dto.variantId,
          type: dto.type,
          quantity: dto.quantity,
          note,
          userId,
        },
      });
      return { movement, stock: row.stock };
    });
  }

  /** The history of one variant, newest first. */
  async movements(
    variantId: string,
    query: PaginationQueryDto,
  ): Promise<Paginated<MovementItem>> {
    const { page, limit } = query;
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      select: { id: true },
    });
    if (!variant) throw notFound();

    const where = { variantId };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        select: {
          id: true,
          type: true,
          quantity: true,
          note: true,
          orderId: true,
          createdAt: true,
          user: { select: { id: true, firstName: true, lastName: true } },
        },
        // The id keeps movements with the same time from moving between pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return new Paginated(rows, { page, limit, total });
  }
}
