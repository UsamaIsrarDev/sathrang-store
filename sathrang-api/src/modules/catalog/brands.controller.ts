import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import type { BrandView } from './brand-view';
import { BrandsService } from './brands.service';

@Public()
@Controller('brands')
export class BrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(): Promise<BrandView[]> {
    return this.brands.list();
  }

  @Get(':slug')
  get(@Param('slug') slug: string): Promise<BrandView> {
    return this.brands.getBySlug(slug);
  }
}
