import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { CategoriesService } from './categories.service';
import type { CategoryDetail, CategoryNode } from './category-tree';

@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  tree(): Promise<CategoryNode[]> {
    return this.categories.tree();
  }

  @Get(':slug')
  get(@Param('slug') slug: string): Promise<CategoryDetail> {
    return this.categories.getBySlug(slug);
  }
}
