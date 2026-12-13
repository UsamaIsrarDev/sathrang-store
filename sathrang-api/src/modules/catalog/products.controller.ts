import { Controller, Get, Param, Query } from '@nestjs/common';
import type { Paginated } from '../../common/pagination';
import { Public } from '../auth/decorators/public.decorator';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import type { ProductDetail, ProductListItem } from './product-view';
import { ProductsService } from './products.service';

@Public()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  list(
    @Query() query: ListProductsQueryDto,
  ): Promise<Paginated<ProductListItem>> {
    return this.products.list(query);
  }

  @Get(':slug')
  get(@Param('slug') slug: string): Promise<ProductDetail> {
    return this.products.getBySlug(slug);
  }
}
