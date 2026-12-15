import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentsConfig } from '../../config/payments.config';
import { MailModule } from '../mail/mail.module';
import { OrdersModule } from '../orders/orders.module';
import { OrderExpiryService } from './order-expiry.service';
import { PaymentGateway } from './payment-gateway';
import { PaymentsService } from './payments.service';
import { StripePaymentGateway } from './stripe-payment-gateway';
import { WebhooksController } from './webhooks.controller';

@Module({
  imports: [MailModule, OrdersModule],
  controllers: [WebhooksController],
  providers: [
    PaymentsService,
    OrderExpiryService,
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
