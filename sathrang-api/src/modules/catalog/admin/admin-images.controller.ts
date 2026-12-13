import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import type { ProductImage } from '../../../generated/prisma/client';
import { Roles } from '../../auth/decorators/roles.decorator';
import { AdminImagesService } from './admin-images.service';
import { AttachImageDto } from './dto/attach-image.dto';
import { ReorderImagesDto } from './dto/reorder-images.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin')
export class AdminImagesController {
  constructor(private readonly images: AdminImagesService) {}

  @Post('products/:productId/images')
  attach(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: AttachImageDto,
  ): Promise<ProductImage> {
    return this.images.attach(productId, dto);
  }

  @Patch('products/:productId/images/reorder')
  reorder(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReorderImagesDto,
  ): Promise<ProductImage[]> {
    return this.images.reorder(productId, dto.imageIds);
  }

  @Delete('images/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.images.remove(id);
  }
}
