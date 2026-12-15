import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Paginated } from '../../common/pagination';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AdminOrderDetail, AdminOrderSummary } from './admin-order-view';
import { AdminOrdersService } from './admin-orders.service';
import { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import { RefundOrderDto } from './dto/refund-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { UpdateOrderTrackingDto } from './dto/update-order-tracking.dto';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get()
  list(
    @Query() query: ListAdminOrdersQueryDto,
  ): Promise<Paginated<AdminOrderSummary>> {
    return this.orders.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminOrderDetail> {
    return this.orders.get(id);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser('id') actorId: string,
  ): Promise<AdminOrderDetail> {
    return this.orders.updateStatus(id, dto, actorId);
  }

  @Patch(':id/tracking')
  updateTracking(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderTrackingDto,
    @CurrentUser('id') actorId: string,
  ): Promise<AdminOrderDetail> {
    return this.orders.updateTracking(id, dto, actorId);
  }

  /** Money: admins only, and a limit of its own against a runaway client. */
  @Roles('ADMIN')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundOrderDto,
    @CurrentUser('id') actorId: string,
  ): Promise<AdminOrderDetail> {
    return this.orders.refund(id, dto, actorId);
  }
}
