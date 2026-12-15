import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Paginated } from '../../common/pagination';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CustomerOrdersService } from './customer-orders.service';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import type { OrderDetail, OrderSummary } from './order-view';

const CANCEL_LIMIT = { default: { limit: 10, ttl: 60_000 } };

/** Any logged-in user, for their own orders. A guest gets `401`. */
@Controller('orders')
export class CustomerOrdersController {
  constructor(private readonly orders: CustomerOrdersService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query() query: ListOrdersQueryDto,
  ): Promise<Paginated<OrderSummary>> {
    return this.orders.list(userId, query);
  }

  @Get(':number')
  get(
    @CurrentUser('id') userId: string,
    @Param('number', ParseIntPipe) number: number,
  ): Promise<OrderDetail> {
    return this.orders.get(userId, number);
  }

  @Throttle(CANCEL_LIMIT)
  @Post(':number/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser('id') userId: string,
    @Param('number', ParseIntPipe) number: number,
  ): Promise<OrderDetail> {
    return this.orders.cancel(userId, number);
  }
}
