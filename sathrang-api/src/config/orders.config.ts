import { registerAs } from '@nestjs/config';
import { validate } from './env.validation';

/**
 * Typed view of the order settings.
 * Read it with `configService.getOrThrow<OrdersConfig>('orders')`.
 */
export interface OrdersConfig {
  /** Minutes an order waits for its payment before it is cancelled. */
  expiryMinutes: number;
}

export const ordersConfig = registerAs('orders', (): OrdersConfig => ({
  expiryMinutes: validate(process.env).ORDER_EXPIRY_MINUTES,
}));
