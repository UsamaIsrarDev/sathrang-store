import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { appConfig } from './config/app.config';
import { authConfig } from './config/auth.config';
import { validate } from './config/env.validation';
import { mailConfig } from './config/mail.config';
import { ordersConfig } from './config/orders.config';
import { paymentsConfig } from './config/payments.config';
import { queueConfig } from './config/queue.config';
import { storageConfig } from './config/storage.config';
import { AddressesModule } from './modules/addresses/addresses.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from './modules/auth/guards/roles.guard';
import { CartModule } from './modules/cart/cart.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { HealthModule } from './modules/health/health.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { MediaModule } from './modules/media/media.module';
import { AdminOrdersModule } from './modules/orders/admin-orders.module';
import { CustomerOrdersModule } from './modules/orders/customer-orders.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SettingsModule } from './modules/settings/settings.module';
import { WishlistModule } from './modules/wishlist/wishlist.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [
        appConfig,
        authConfig,
        mailConfig,
        ordersConfig,
        paymentsConfig,
        queueConfig,
        storageConfig,
      ],
      validate,
    }),
    // General limit: 100 requests per minute per IP. Sensitive routes (login,
    // register, forgot password) get a stricter `@Throttle()` of their own.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    AddressesModule,
    AdminOrdersModule,
    CartModule,
    CatalogModule,
    CheckoutModule,
    CouponsModule,
    CustomerOrdersModule,
    HealthModule,
    InventoryModule,
    MaintenanceModule,
    MediaModule,
    OrdersModule,
    PaymentsModule,
    SettingsModule,
    WishlistModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Guards run in this order: rate limit first (so a flood is stopped before
    // any database lookup), then login, then roles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule {}
