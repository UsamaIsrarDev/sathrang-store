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
import type { ProductVariant } from '../../../generated/prisma/client';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { AdminVariantsService } from './admin-variants.service';
import { assertHasChanges } from './catalog-errors';
import { CreateVariantDto } from './dto/create-variant.dto';
import { UpdateVariantDto } from './dto/update-variant.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin')
export class AdminVariantsController {
  constructor(private readonly variants: AdminVariantsService) {}

  @Post('products/:productId/variants')
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateVariantDto,
    @CurrentUser('id') userId: string,
  ): Promise<ProductVariant> {
    return this.variants.create(productId, dto, userId);
  }

  @Patch('variants/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVariantDto,
  ): Promise<ProductVariant> {
    assertHasChanges(dto);
    return this.variants.update(id, dto);
  }

  @Delete('variants/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.variants.remove(id);
  }
}
