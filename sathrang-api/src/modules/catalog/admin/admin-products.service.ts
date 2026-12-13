import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import { Paginated } from '../../../common/pagination';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  assertPricing,
  assertPublishable,
  escapeLike,
  toAdminListItem,
  type AdminProduct,
  type AdminProductListItem,
} from './admin-product-rules';
import { AdminImagesService } from './admin-images.service';
import { slugFor, toCatalogError } from './catalog-errors';
import type { CreateProductDto } from './dto/create-product.dto';
import type { ListAdminProductsQueryDto } from './dto/list-admin-products-query.dto';
import type { UpdateProductDto } from './dto/update-product.dto';
import { lockProduct } from './product-lock';

const RELATIONS = {
  brand: true,
  category: true,
  variants: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
  images: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.ProductInclude;

const TAKEN = 'A product with this slug or SKU already exists';
const GONE = 'The category or brand no longer exists. Reload and try again';
const HAS_HISTORY =
  'The product has stock history and cannot be deleted. Archive it instead';
const notFound = () => new NotFoundException('Product not found');

/** A foreign key that blocks the write is a conflict with another change. */
function toProductError(error: unknown, blocked: string): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'P2003') return new ConflictException(blocked);
  return toCatalogError(error, TAKEN, notFound());
}

/** Friendly 422s for a category or brand that does not exist. */
async function assertPlacement(
  tx: Prisma.TransactionClient,
  categoryId: string | undefined,
  brandId: string | null | undefined,
): Promise<void> {
  if (
    categoryId &&
    !(await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    }))
  ) {
    throw new FieldValidationException('categoryId', 'Category not found');
  }
  if (
    brandId &&
    !(await tx.brand.findUnique({
      where: { id: brandId },
      select: { id: true },
    }))
  ) {
    throw new FieldValidationException('brandId', 'Brand not found');
  }
}

@Injectable()
export class AdminProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: AdminImagesService,
  ) {}

  /** Every status, newest first. */
  async list(
    query: ListAdminProductsQueryDto,
  ): Promise<Paginated<AdminProductListItem>> {
    const { page, limit } = query;
    const search = query.search ? escapeLike(query.search) : undefined;
    const where: Prisma.ProductWhereInput = {
      status: query.status,
      categoryId: query.categoryId,
      brandId: query.brandId,
      OR: search
        ? [
            { title: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
            {
              variants: {
                some: { sku: { contains: search, mode: 'insensitive' } },
              },
            },
          ]
        : undefined,
    };
    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: RELATIONS,
        // The id keeps products with the same time from moving between pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return new Paginated(products.map(toAdminListItem), { page, limit, total });
  }

  async get(id: string): Promise<AdminProduct> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: RELATIONS,
    });
    if (!product) throw notFound();
    return product;
  }

  /**
   * Creates the product and its first variant together. Opening stock is
   * written as a `PURCHASE` movement, because stock never changes without one.
   */
  async create(dto: CreateProductDto, userId: string): Promise<AdminProduct> {
    const { variant, ...fields } = dto;
    const slug = slugFor(dto.title, dto.slug);
    assertPricing(
      variant.priceCents,
      variant.compareAtCents,
      'variant.compareAtCents',
    );
    assertPublishable(dto.status, [{ isActive: variant.isActive ?? true }]);

    try {
      return await this.prisma.$transaction(async (tx) => {
        await assertPlacement(tx, dto.categoryId, dto.brandId);
        const product = await tx.product.create({
          data: {
            ...fields,
            slug,
            variants: {
              create: Object.assign({}, variant, {
                options: variant.options ?? undefined,
              }),
            },
          },
          include: RELATIONS,
        });
        const [created] = product.variants;
        if (created && created.stock > 0) {
          await tx.stockMovement.create({
            data: {
              variantId: created.id,
              type: 'PURCHASE',
              quantity: created.stock,
              note: 'Opening stock',
              userId,
            },
          });
        }
        return product;
      });
    } catch (error) {
      throw toProductError(error, GONE);
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<AdminProduct> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Waits for a variant change of this product, so the check below sees it.
        await lockProduct(tx, id);
        const variants = await tx.productVariant.findMany({
          where: { productId: id },
          select: { isActive: true },
        });
        await assertPlacement(tx, dto.categoryId, dto.brandId);
        assertPublishable(dto.status, variants);
        return tx.product.update({
          where: { id },
          data: dto,
          include: RELATIONS,
        });
      });
    } catch (error) {
      throw toProductError(error, GONE);
    }
  }

  /**
   * Only a product without stock history can go. The database refuses the
   * rest, so a product that has ever held stock is archived instead.
   */
  async remove(id: string): Promise<void> {
    // The images go with the product (cascade); their files must follow.
    const images = await this.prisma.productImage.findMany({
      where: { productId: id },
      select: { url: true },
    });
    try {
      await this.prisma.product.delete({ where: { id } });
    } catch (error) {
      throw toProductError(error, HAS_HISTORY);
    }
    await this.images.release(images.map((image) => image.url));
  }
}
