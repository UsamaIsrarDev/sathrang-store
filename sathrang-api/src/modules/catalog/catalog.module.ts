import { AdminBrandsController } from './admin/admin-brands.controller';
import { AdminBrandsService } from './admin/admin-brands.service';
import { AdminImagesController } from './admin/admin-images.controller';
import { AdminImagesService } from './admin/admin-images.service';
import { AdminCategoriesController } from './admin/admin-categories.controller';
import { AdminCategoriesService } from './admin/admin-categories.service';
import { AdminProductsController } from './admin/admin-products.controller';
import { AdminProductsService } from './admin/admin-products.service';
import { AdminVariantsController } from './admin/admin-variants.controller';
import { AdminVariantsService } from './admin/admin-variants.service';
import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [MediaModule],
  controllers: [
    BrandsController,
    CategoriesController,
    ProductsController,
    AdminBrandsController,
    AdminCategoriesController,
    AdminProductsController,
    AdminVariantsController,
    AdminImagesController,
  ],
  providers: [
    BrandsService,
    CategoriesService,
    ProductsService,
    AdminBrandsService,
    AdminCategoriesService,
    AdminProductsService,
    AdminVariantsService,
    AdminImagesService,
  ],
  exports: [ProductsService],
})
export class CatalogModule {}
