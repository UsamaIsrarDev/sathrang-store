import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import { Prisma, type ProductVariant } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { assertPricing, leavesNoActiveVariant } from './admin-product-rules';
import { toCatalogError } from './catalog-errors';
import type { CreateVariantDto } from './dto/create-variant.dto';
import type { UpdateVariantDto } from './dto/update-variant.dto';
import { lockProduct } from './product-lock';

const TAKEN = 'A variant with this SKU already exists';
const HAS_HISTORY =
  'The variant has stock history and cannot be deleted. Switch it off instead';
const notFound = () => new NotFoundException('Variant not found');

/** A foreign key that blocks the delete means the variant has stock history. */
function toVariantError(error: unknown): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'P2003') return new ConflictException(HAS_HISTORY);
  return toCatalogError(error, TAKEN, notFound());
}

/** Locks the product that owns a variant, then reads the variant again. */
async function lockOwner(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<{
  variant: ProductVariant;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}> {
  const found = await tx.productVariant.findUnique({
    where: { id },
    select: { productId: true },
  });
  if (!found) throw notFound();
  const status = await lockProduct(tx, found.productId);
  // Read again: the variant may have been deleted while this waited.
  const variant = await tx.productVariant.findUnique({ where: { id } });
  if (!variant) throw notFound();
  return { variant, status };
}

async function otherActive(
  tx: Prisma.TransactionClient,
  variant: ProductVariant,
): Promise<number> {
  return tx.productVariant.count({
    where: {
      productId: variant.productId,
      isActive: true,
      id: { not: variant.id },
    },
  });
}

@Injectable()
export class AdminVariantsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds a variant. Opening stock is written as a `PURCHASE` movement. */
  async create(
    productId: string,
    dto: CreateVariantDto,
    userId: string,
  ): Promise<ProductVariant> {
    assertPricing(dto.priceCents, dto.compareAtCents, 'compareAtCents');
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProduct(tx, productId);
        const variant = await tx.productVariant.create({
          data: Object.assign({}, dto, {
            productId,
            options: dto.options ?? undefined,
          }),
        });
        if (variant.stock > 0) {
          await tx.stockMovement.create({
            data: {
              variantId: variant.id,
              type: 'PURCHASE',
              quantity: variant.stock,
              note: 'Opening stock',
              userId,
            },
          });
        }
        return variant;
      });
    } catch (error) {
      throw toVariantError(error);
    }
  }

  async update(id: string, dto: UpdateVariantDto): Promise<ProductVariant> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { variant, status } = await lockOwner(tx, id);

        // The new price must still fit the original price that stays.
        const compareAt =
          dto.compareAtCents === undefined
            ? variant.compareAtCents
            : dto.compareAtCents;
        assertPricing(
          dto.priceCents ?? variant.priceCents,
          compareAt,
          dto.compareAtCents === undefined ? 'priceCents' : 'compareAtCents',
        );

        if (
          dto.isActive === false &&
          variant.isActive &&
          leavesNoActiveVariant(status, await otherActive(tx, variant))
        ) {
          throw new FieldValidationException(
            'isActive',
            'A published product needs an active variant. Unpublish or archive the product first',
          );
        }

        return tx.productVariant.update({
          where: { id },
          data: Object.assign({}, dto, {
            // A JSON column needs its own "no value" marker for `null`.
            options: dto.options === null ? Prisma.DbNull : dto.options,
          }),
        });
      });
    } catch (error) {
      throw toVariantError(error);
    }
  }

  /**
   * A product keeps at least one variant, a published product keeps an active
   * one, and a variant with stock history stays (the database refuses it).
   */
  async remove(id: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const { variant, status } = await lockOwner(tx, id);

        const siblings = await tx.productVariant.count({
          where: { productId: variant.productId, id: { not: id } },
        });
        if (siblings === 0) {
          throw new ConflictException(
            'A product needs at least one variant. Delete or archive the product instead',
          );
        }
        if (
          variant.isActive &&
          leavesNoActiveVariant(status, await otherActive(tx, variant))
        ) {
          throw new ConflictException(
            'A published product needs an active variant. Unpublish or archive the product first',
          );
        }
        await tx.productVariant.delete({ where: { id } });
      });
    } catch (error) {
      throw toVariantError(error);
    }
  }
}
