import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { Paginated } from '../../common/pagination';
import type { StockMovement } from '../../generated/prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ListInventoryQueryDto } from './dto/list-inventory-query.dto';
import {
  InventoryService,
  type InventoryItem,
  type MovementItem,
} from './inventory.service';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(
    @Query() query: ListInventoryQueryDto,
  ): Promise<Paginated<InventoryItem>> {
    return this.inventory.list(query);
  }

  @Post('adjust')
  adjust(
    @Body() dto: AdjustStockDto,
    @CurrentUser('id') userId: string,
  ): Promise<{ movement: StockMovement; stock: number }> {
    return this.inventory.adjust(dto, userId);
  }

  @Get(':variantId/movements')
  movements(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<MovementItem>> {
    return this.inventory.movements(variantId, query);
  }
}
