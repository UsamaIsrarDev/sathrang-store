import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Category, Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { slugFor, toCatalogError } from './catalog-errors';
import { assertValidParent } from './category-placement';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';

/** What staff see: the whole record and how much depends on it. */
export type AdminCategory = Category & {
  productCount: number;
  childCount: number;
};

const COUNT = {
  _count: { select: { products: true, children: true } },
} as const;
const TAKEN = 'A category with this slug already exists';
const notFound = () => new NotFoundException('Category not found');

function toAdminCategory({
  _count,
  ...category
}: Category & {
  _count: { products: number; children: number };
}): AdminCategory {
  return {
    ...category,
    productCount: _count.products,
    childCount: _count.children,
  };
}

/**
 * One tree change at a time, until the transaction ends. Without it two moves
 * ("A under B" and "B under A") could both pass the check and make a loop.
 */
async function lockTree(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('category-tree'))`;
}

async function checkParent(
  tx: Prisma.TransactionClient,
  parentId: string,
  id?: string,
): Promise<void> {
  const all = await tx.category.findMany({
    select: { id: true, parentId: true },
  });
  assertValidParent(all, parentId, id);
}

@Injectable()
export class AdminCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** A flat list of all categories, inactive ones included. */
  async list(): Promise<AdminCategory[]> {
    const categories = await this.prisma.category.findMany({
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      include: COUNT,
    });
    return categories.map(toAdminCategory);
  }

  async create(dto: CreateCategoryDto): Promise<AdminCategory> {
    const slug = slugFor(dto.name, dto.slug);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockTree(tx);
        if (dto.parentId) await checkParent(tx, dto.parentId);
        return toAdminCategory(
          await tx.category.create({
            data: Object.assign({}, dto, { slug }),
            include: COUNT,
          }),
        );
      });
    } catch (error) {
      throw toCatalogError(error, TAKEN, notFound());
    }
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<AdminCategory> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockTree(tx);
        if (!(await tx.category.findUnique({ where: { id } }))) {
          throw notFound();
        }
        if (dto.parentId) await checkParent(tx, dto.parentId, id);
        return toAdminCategory(
          await tx.category.update({
            where: { id },
            data: dto,
            include: COUNT,
          }),
        );
      });
    } catch (error) {
      throw toCatalogError(error, TAKEN, notFound());
    }
  }

  /** Refused while it has products or subcategories. */
  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockTree(tx);
      // Makes a product that is being put in this category wait.
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT "id" FROM "Category" WHERE "id" = ${id}::uuid FOR UPDATE`;
      if (locked.length === 0) {
        throw notFound();
      }
      const [products, children] = [
        await tx.product.count({ where: { categoryId: id } }),
        await tx.category.count({ where: { parentId: id } }),
      ];
      if (products || children) {
        throw new ConflictException(
          'The category has products or subcategories. Move them or deactivate the category',
        );
      }
      await tx.category.delete({ where: { id } });
    });
  }
}
