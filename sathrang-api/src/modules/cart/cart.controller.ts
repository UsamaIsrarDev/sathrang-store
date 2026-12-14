import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  OptionalAuth,
  OptionalUser,
} from '../auth/decorators/optional-auth.decorator';
import type { AuthUser } from '../auth/auth.types';
import { CartToken } from './cart-token.decorator';
import { CART_TOKEN_HEADER } from './cart-rules';
import {
  CartService,
  type CartView,
  type MergeResult,
  type Viewer,
} from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

/** A logged-in user's cart is found by the user, a guest's by the token. */
export function viewerOf(
  user: AuthUser | undefined,
  token: string | undefined,
): Viewer {
  return user ? { userId: user.id } : { token };
}

@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @OptionalAuth()
  @Get()
  get(
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<CartView> {
    return this.cart.get(viewerOf(user, token));
  }

  @OptionalAuth()
  @Post('items')
  add(
    @Body() dto: AddCartItemDto,
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<CartView> {
    return this.cart.add(viewerOf(user, token), dto);
  }

  /** After a login: needs the access token, and the guest token in the header. */
  @Post('merge')
  @HttpCode(HttpStatus.OK)
  merge(
    @CurrentUser('id') userId: string,
    @Headers(CART_TOKEN_HEADER) rawToken: string | undefined,
  ): Promise<MergeResult> {
    return this.cart.merge(userId, rawToken);
  }

  @OptionalAuth()
  @Patch('items/:itemId')
  setQuantity(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateCartItemDto,
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<CartView> {
    return this.cart.setQuantity(viewerOf(user, token), itemId, dto.quantity);
  }

  @OptionalAuth()
  @Delete('items/:itemId')
  remove(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<CartView> {
    return this.cart.remove(viewerOf(user, token), itemId);
  }

  @OptionalAuth()
  @Delete()
  clear(
    @OptionalUser() user: AuthUser | undefined,
    @CartToken() token: string | undefined,
  ): Promise<CartView> {
    return this.cart.clear(viewerOf(user, token));
  }
}
