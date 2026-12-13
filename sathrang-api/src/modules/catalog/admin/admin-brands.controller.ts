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
} from '@nestjs/common';
import { Roles } from '../../auth/decorators/roles.decorator';
import { AdminBrandsService, type AdminBrand } from './admin-brands.service';
import { assertHasChanges } from './catalog-errors';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/brands')
export class AdminBrandsController {
  constructor(private readonly brands: AdminBrandsService) {}

  @Get()
  list(): Promise<AdminBrand[]> {
    return this.brands.list();
  }

  @Post()
  create(@Body() dto: CreateBrandDto): Promise<AdminBrand> {
    return this.brands.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandDto,
  ): Promise<AdminBrand> {
    assertHasChanges(dto);
    return this.brands.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.brands.remove(id);
  }
}
