import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { Paginated } from '../../../common/pagination';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import type { AdminProduct, AdminProductListItem } from './admin-product-rules';
import { AdminProductsService } from './admin-products.service';
import { assertHasChanges } from './catalog-errors';
import { CreateProductDto } from './dto/create-product.dto';
import { ListAdminProductsQueryDto } from './dto/list-admin-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  @Get()
  list(
    @Query() query: ListAdminProductsQueryDto,
  ): Promise<Paginated<AdminProductListItem>> {
    return this.products.list(query);
  }

  @Post()
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser('id') userId: string,
  ): Promise<AdminProduct> {
    return this.products.create(dto, userId);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminProduct> {
    return this.products.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<AdminProduct> {
    assertHasChanges(dto);
    return this.products.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.products.remove(id);
  }
}
