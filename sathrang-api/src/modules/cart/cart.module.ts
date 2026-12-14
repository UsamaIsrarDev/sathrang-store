import { Module } from '@nestjs/common';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({
  controllers: [CartController],
  providers: [CartService],
  // Checkout prices the same cart the customer sees.
  exports: [CartService],
})
export class CartModule {}
