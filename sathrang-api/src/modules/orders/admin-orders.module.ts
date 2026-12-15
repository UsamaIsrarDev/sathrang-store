import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { AdminOrdersController } from './admin-orders.controller';
import { AdminOrdersService } from './admin-orders.service';
import { OrdersModule } from './orders.module';

/** The staff order routes. Cancelling needs the payment provider. */
@Module({
  imports: [OrdersModule, PaymentsModule],
  controllers: [AdminOrdersController],
  providers: [AdminOrdersService],
})
export class AdminOrdersModule {}
