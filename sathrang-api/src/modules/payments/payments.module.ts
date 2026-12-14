import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentsConfig } from '../../config/payments.config';
import { OrdersModule } from '../orders/orders.module';
import { PaymentGateway } from './payment-gateway';
import { PaymentsService } from './payments.service';
import { StripePaymentGateway } from './stripe-payment-gateway';
import { WebhooksController } from './webhooks.controller';

@Module({
  imports: [OrdersModule],
  controllers: [WebhooksController],
  providers: [
    PaymentsService,
    {
      provide: PaymentGateway,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new StripePaymentGateway(config.getOrThrow<PaymentsConfig>('payments')),
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
