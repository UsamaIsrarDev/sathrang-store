import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { CustomerOrdersController } from './customer-orders.controller';
import { CustomerOrdersService } from './customer-orders.service';
import { OrdersModule } from './orders.module';

/**
 * Lives apart from `OrdersModule` because cancelling needs the payment
 * provider, and `PaymentsModule` already depends on `OrdersModule`.
 */
@Module({
  imports: [OrdersModule, PaymentsModule],
  controllers: [CustomerOrdersController],
  providers: [CustomerOrdersService],
})
export class CustomerOrdersModule {}
