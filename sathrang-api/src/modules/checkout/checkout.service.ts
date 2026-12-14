import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Coupon, CouponType } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CartService,
  type CartLine,
  type CartView,
  type Viewer,
} from '../cart/cart.service';
import { assertCouponUsable } from '../coupons/coupon-rules';
import { SettingsService } from '../settings/settings.service';
import { calculateTotals, discountFor, type Totals } from './checkout-totals';

export interface AppliedCoupon {
  code: string;
  type: CouponType;
  value: number;
}

export interface Quote extends Totals {
  items: CartLine[];
  currency: string;
  coupon: AppliedCoupon | null;
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cart: CartService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * What the cart would cost now. Nothing is saved or reserved, and the coupon
   * is not counted as used: that happens when the order is created.
   */
  async quote(viewer: Viewer, couponCode?: string): Promise<Quote> {
    const cart = await this.buyableCart(viewer);
    const coupon = couponCode
      ? await this.usableCoupon(couponCode, cart.subtotalCents)
      : null;
    const [shipping, tax] = await Promise.all([
      this.settings.get('shipping'),
      this.settings.get('tax'),
    ]);

    return {
      items: cart.items,
      currency: cart.currency,
      coupon: coupon && {
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
      },
      ...calculateTotals(cart.subtotalCents, coupon, shipping, tax),
    };
  }

  /** Checks a code against the current cart. */
  async validateCoupon(
    viewer: Viewer,
    code: string,
  ): Promise<AppliedCoupon & { discountCents: number }> {
    const { subtotalCents } = await this.buyableCart(viewer);
    const coupon = await this.usableCoupon(code, subtotalCents);
    return {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      discountCents: discountFor(subtotalCents, coupon),
    };
  }

  /**
   * A cart that can be bought as it is. A line that cannot be bought is
   * refused, not skipped, so the customer never pays for a different cart
   * than the one on screen.
   */
  private async buyableCart(viewer: Viewer): Promise<CartView> {
    const cart = await this.cart.get(viewer);
    if (cart.items.length === 0) {
      throw new BadRequestException({
        error: 'EMPTY_CART',
        message: 'The cart is empty',
      });
    }
    const blocked = cart.items.filter((line) => !line.available);
    if (blocked.length > 0) {
      throw new ConflictException({
        error: 'OUT_OF_STOCK',
        message: 'Some items cannot be bought. Update the cart',
        details: blocked.map((line) => ({
          variantId: line.variantId,
          available: line.availableQuantity,
        })),
      });
    }
    return cart;
  }

  private async usableCoupon(
    code: string,
    subtotalCents: number,
  ): Promise<Coupon> {
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    return assertCouponUsable(coupon, subtotalCents);
  }
}
