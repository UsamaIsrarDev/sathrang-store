import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { toBrandView, type BrandView } from './brand-view';

@Injectable()
export class BrandsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active brands, by name. */
  async list(): Promise<BrandView[]> {
    const brands = await this.prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return brands.map(toBrandView);
  }

  /** An inactive brand is "not found", like an unknown one. */
  async getBySlug(slug: string): Promise<BrandView> {
    const brand = await this.prisma.brand.findFirst({
      where: { slug, isActive: true },
    });
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }
    return toBrandView(brand);
  }
}
