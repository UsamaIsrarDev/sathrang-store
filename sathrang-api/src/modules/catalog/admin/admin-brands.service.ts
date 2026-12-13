import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Brand } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { slugFor, toCatalogError } from './catalog-errors';
import type { CreateBrandDto } from './dto/create-brand.dto';
import type { UpdateBrandDto } from './dto/update-brand.dto';

/** What staff see: the whole record and how much depends on it. */
export type AdminBrand = Brand & { productCount: number };

const COUNT = { _count: { select: { products: true } } } as const;
const TAKEN = 'A brand with this name or slug already exists';
const notFound = () => new NotFoundException('Brand not found');

function toAdminBrand({
  _count,
  ...brand
}: Brand & { _count: { products: number } }): AdminBrand {
  return { ...brand, productCount: _count.products };
}

@Injectable()
export class AdminBrandsService {
  constructor(private readonly prisma: PrismaService) {}

  /** All brands, inactive ones included. */
  async list(): Promise<AdminBrand[]> {
    const brands = await this.prisma.brand.findMany({
      orderBy: { name: 'asc' },
      include: COUNT,
    });
    return brands.map(toAdminBrand);
  }

  async create(dto: CreateBrandDto): Promise<AdminBrand> {
    const slug = slugFor(dto.name, dto.slug);
    try {
      return toAdminBrand(
        await this.prisma.brand.create({
          data: Object.assign({}, dto, { slug }),
          include: COUNT,
        }),
      );
    } catch (error) {
      throw toCatalogError(error, TAKEN, notFound());
    }
  }

  async update(id: string, dto: UpdateBrandDto): Promise<AdminBrand> {
    try {
      return toAdminBrand(
        await this.prisma.brand.update({
          where: { id },
          data: dto,
          include: COUNT,
        }),
      );
    } catch (error) {
      throw toCatalogError(error, TAKEN, notFound());
    }
  }

  /** Refused while products use the brand: deactivate it instead. */
  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The lock makes a product that is being given this brand wait, so it
      // cannot slip in between the count and the delete.
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT "id" FROM "Brand" WHERE "id" = ${id}::uuid FOR UPDATE`;
      if (locked.length === 0) {
        throw notFound();
      }
      if (await tx.product.count({ where: { brandId: id } })) {
        throw new ConflictException(
          'The brand has products. Move them or deactivate the brand',
        );
      }
      await tx.brand.delete({ where: { id } });
    });
  }
}
