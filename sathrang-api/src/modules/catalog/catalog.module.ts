import { AdminBrandsController } from './admin/admin-brands.controller';
import { AdminBrandsService } from './admin/admin-brands.service';
import { AdminCategoriesController } from './admin/admin-categories.controller';
import { AdminCategoriesService } from './admin/admin-categories.service';
import { Module } from '@nestjs/common';
import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  controllers: [
    BrandsController,
    CategoriesController,
    ProductsController,
    AdminBrandsController,
    AdminCategoriesController,
  ],
  providers: [
    BrandsService,
    CategoriesService,
    ProductsService,
    AdminBrandsService,
    AdminCategoriesService,
  ],
})
export class CatalogModule {}
