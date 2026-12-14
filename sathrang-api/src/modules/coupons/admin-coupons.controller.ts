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
import type { Paginated } from '../../common/pagination';
import type { Coupon } from '../../generated/prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { assertHasChanges } from '../catalog/admin/catalog-errors';
import { AdminCouponsService } from './admin-coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { ListCouponsQueryDto } from './dto/list-coupons-query.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(private readonly coupons: AdminCouponsService) {}

  @Get()
  list(@Query() query: ListCouponsQueryDto): Promise<Paginated<Coupon>> {
    return this.coupons.list(query);
  }

  @Post()
  create(@Body() dto: CreateCouponDto): Promise<Coupon> {
    return this.coupons.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
  ): Promise<Coupon> {
    assertHasChanges(dto);
    return this.coupons.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.coupons.remove(id);
  }
}
