import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { CustomerOrdersController } from './customer-orders.controller';
import { CustomerOrdersService } from './customer-orders.service';
import { OrderTrackingController } from './order-tracking.controller';
import { OrderTrackingService } from './order-tracking.service';
import { OrdersModule } from './orders.module';

/**
 * The customer-facing order routes: a customer's own orders, and the public
 * order lookup. Lives apart from `OrdersModule` because cancelling needs the payment
 * provider, and `PaymentsModule` already depends on `OrdersModule`.
 */
@Module({
  imports: [OrdersModule, PaymentsModule],
  controllers: [CustomerOrdersController, OrderTrackingController],
  providers: [CustomerOrdersService, OrderTrackingService],
})
export class CustomerOrdersModule {}
