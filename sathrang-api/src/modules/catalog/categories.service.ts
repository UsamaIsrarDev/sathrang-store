import { Injectable, NotFoundException } from '@nestjs/common';
import type { Category } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  buildCategoryTree,
  findCategoryDetail,
  type CategoryDetail,
  type CategoryNode,
} from './category-tree';

/**
 * A shop has tens of categories, not thousands, so both calls read all active
 * categories and work in memory. That keeps the "inactive parent hides its
 * children" rule in one place (`category-tree.ts`) instead of in recursive SQL.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async tree(): Promise<CategoryNode[]> {
    return buildCategoryTree(await this.active());
  }

  async getBySlug(slug: string): Promise<CategoryDetail> {
    const detail = findCategoryDetail(await this.active(), slug);
    if (!detail) {
      throw new NotFoundException('Category not found');
    }
    return detail;
  }

  private active(): Promise<Category[]> {
    return this.prisma.category.findMany({ where: { isActive: true } });
  }
}
