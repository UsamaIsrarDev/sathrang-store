import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type {
  Coupon,
  CouponType,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { isPurchasable, lineLimit, parseGuestToken } from '../cart/cart-rules';
import {
  CartService,
  type CartLine,
  type CartView,
  type Viewer,
} from '../cart/cart.service';
import { STOCK_CAP } from '../catalog/product-view';
import { assertCouponUsable } from '../coupons/coupon-rules';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from '../payments/payments.service';
import { SettingsService } from '../settings/settings.service';
import { calculateTotals, discountFor, type Totals } from './checkout-totals';
import type { PlaceOrderDto } from './dto/place-order.dto';
import {
  addressNotFound,
  chooseAddress,
  orderEmail,
  snapshotOf,
  type AddressChoice,
  type AddressSnapshot,
} from './order-rules';

type Tx = Prisma.TransactionClient;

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

export interface PlacedItem {
  productTitle: string;
  variantTitle: string;
  sku: string;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
}

export interface PlacedOrder {
  order: Totals & {
    number: number;
    status: OrderStatus;
    currency: string;
    email: string;
    placedAt: Date;
    items: PlacedItem[];
  };
  payment: {
    provider: PaymentProvider;
    status: PaymentStatus;
    /** What the browser needs to pay with the provider's SDK. */
    clientSecret: string;
  };
}

/** An order that is saved and waits for its payment to be started. */
interface CreatedOrder {
  order: PlacedOrder['order'];
  provider: PaymentProvider;
  status: PaymentStatus;
  orderId: string;
  paymentId: string;
  cartId: string;
}

const emptyCart = () =>
  new BadRequestException({
    error: 'EMPTY_CART',
    message: 'The cart is empty',
  });

function outOfStock(details: { variantId: string; available: number }[]) {
  return new ConflictException({
    error: 'OUT_OF_STOCK',
    message: 'Some items cannot be bought. Update the cart',
    details,
  });
}

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cart: CartService,
    private readonly settings: SettingsService,
    private readonly payments: PaymentsService,
    private readonly orders: OrdersService,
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
   * Turns the cart into an order, in one transaction: the stock is taken, the
   * coupon is counted, the order, its payment and the stock history are
   * written, and the cart is emptied. Then the payment is started with the
   * provider, and the browser gets what it needs to pay. Nothing is paid yet:
   * the order waits in `PENDING_PAYMENT` and only a payment webhook can mark
   * it paid.
   *
   * The provider is called after the transaction, not inside it, so a slow
   * provider never holds the stock rows. If the provider fails, the order is
   * cancelled at once: the stock and the coupon use come back, and so does the
   * cart, so the customer can try again.
   *
   * Everything is decided inside the transaction, with the cart row locked, so
   * two clicks on "Pay" make one order (the second finds an empty cart) and two
   * buyers of the last unit cannot both get it.
   */
  async placeOrder(
    viewer: Viewer,
    user: AuthUser | undefined,
    dto: PlaceOrderDto,
  ): Promise<PlacedOrder> {
    const email = orderEmail(user?.email, dto.email);
    const shippingChoice = chooseAddress(
      'shippingAddress',
      dto.shippingAddressId,
      dto.shippingAddress,
    );
    if (!shippingChoice) {
      throw new FieldValidationException(
        'shippingAddress',
        'A shipping address is required',
      );
    }
    const billingChoice = chooseAddress(
      'billingAddress',
      dto.billingAddressId,
      dto.billingAddress,
    );
    // Before anything is taken: an order that cannot be paid must not hold stock.
    this.payments.assertAvailable();
    const [shipping, tax] = await Promise.all([
      this.settings.get('shipping'),
      this.settings.get('tax'),
    ]);

    const created = await this.prisma.$transaction(async (tx) => {
      const shippingAddress = await this.snapshot(tx, user, shippingChoice);
      const billingAddress = billingChoice
        ? await this.snapshot(tx, user, billingChoice)
        : shippingAddress;

      const cart = await this.lockedCart(tx, viewer);
      const lines = await tx.cartItem.findMany({
        where: { cartId: cart.id },
        // A fixed order, so two orders that share variants cannot wait for each
        // other's rows.
        orderBy: { variantId: 'asc' },
        include: {
          variant: {
            include: { product: { select: { title: true, status: true } } },
          },
        },
      });
      if (lines.length === 0) throw emptyCart();

      const blocked = lines.filter(
        ({ variant, quantity }) =>
          !isPurchasable({
            isActive: variant.isActive,
            productStatus: variant.product.status,
          }) || variant.stock < quantity,
      );
      if (blocked.length > 0) {
        throw outOfStock(
          blocked.map(({ variant }) => ({
            variantId: variant.id,
            available: Math.min(
              lineLimit(
                isPurchasable({
                  isActive: variant.isActive,
                  productStatus: variant.product.status,
                }),
                variant.stock,
              ),
              STOCK_CAP,
            ),
          })),
        );
      }

      // The database decides: this UPDATE only applies while the stock is
      // enough, so two buyers of the last unit cannot both pass the check
      // above. It also returns the price at this moment, which the order keeps.
      const sold: (PlacedItem & { variantId: string })[] = [];
      let currency = '';
      for (const line of lines) {
        const [row] = await tx.$queryRaw<
          {
            sku: string;
            title: string;
            priceCents: number;
            currency: string;
          }[]
        >`
          UPDATE "ProductVariant"
          SET "stock" = "stock" - ${line.quantity}, "updatedAt" = now()
          WHERE "id" = ${line.variantId}::uuid
            AND "isActive"
            AND "stock" >= ${line.quantity}
          RETURNING "sku", "title", "priceCents", "currency"`;
        if (!row) {
          const now = await tx.productVariant.findUnique({
            where: { id: line.variantId },
            select: { stock: true },
          });
          throw outOfStock([
            {
              variantId: line.variantId,
              available: Math.min(now?.stock ?? 0, STOCK_CAP),
            },
          ]);
        }
        currency ||= row.currency;
        sold.push({
          variantId: line.variantId,
          productTitle: line.variant.product.title,
          variantTitle: row.title,
          sku: row.sku,
          unitPriceCents: row.priceCents,
          quantity: line.quantity,
          totalCents: row.priceCents * line.quantity,
        });
      }
      const subtotalCents = sold.reduce((sum, i) => sum + i.totalCents, 0);

      const coupon = dto.couponCode
        ? await this.useCoupon(tx, dto.couponCode, subtotalCents)
        : null;
      const totals = calculateTotals(subtotalCents, coupon, shipping, tax);

      const order = await tx.order.create({
        data: {
          userId: user?.id ?? null,
          email,
          currency,
          ...totals,
          couponId: coupon?.id ?? null,
          shippingAddress,
          billingAddress,
          note: dto.note || null,
          items: { create: sold },
          statusHistory: { create: { status: 'PENDING_PAYMENT' } },
          payments: {
            create: {
              provider: dto.paymentProvider,
              amountCents: totals.totalCents,
              currency,
            },
          },
        },
        include: { payments: true },
      });

      await tx.stockMovement.createMany({
        data: lines.map((line) => ({
          variantId: line.variantId,
          type: 'SALE' as const,
          quantity: -line.quantity,
          note: `Order ${order.number}`,
          orderId: order.id,
        })),
      });
      // The cart itself (and a guest's token) stays, as after a clear.
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      const [payment] = order.payments;
      return {
        orderId: order.id,
        paymentId: payment!.id,
        cartId: cart.id,
        provider: payment!.provider,
        status: payment!.status,
        order: {
          number: order.number,
          status: order.status,
          currency,
          email,
          placedAt: order.placedAt,
          ...totals,
          items: sold.map((item) => ({
            productTitle: item.productTitle,
            variantTitle: item.variantTitle,
            sku: item.sku,
            unitPriceCents: item.unitPriceCents,
            quantity: item.quantity,
            totalCents: item.totalCents,
          })),
        },
      } satisfies CreatedOrder;
    });

    try {
      const { clientSecret } = await this.payments.start({
        paymentId: created.paymentId,
        orderNumber: created.order.number,
        amountCents: created.order.totalCents,
        currency: created.order.currency,
      });
      return {
        order: created.order,
        payment: {
          provider: created.provider,
          status: created.status,
          clientSecret,
        },
      };
    } catch (error) {
      await this.abandon(created);
      throw error;
    }
  }

  /**
   * The payment could not be started, so nobody will ever pay this order.
   * Cancel it and give the cart back. A failure here is logged, and the
   * original error is still the one the customer sees.
   */
  private async abandon(created: CreatedOrder): Promise<void> {
    try {
      const returned = await this.orders.releaseUnpaid(
        created.orderId,
        'Payment could not be started',
      );
      if (returned && returned.length > 0) {
        await this.prisma.cartItem.createMany({
          data: returned.map(({ variantId, quantity }) => ({
            cartId: created.cartId,
            variantId,
            quantity,
          })),
          // Something the customer added meanwhile stays as it is.
          skipDuplicates: true,
        });
      }
    } catch (error) {
      this.logger.error(
        `Order ${created.order.number} could not be cancelled after a payment error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * A cart that can be bought as it is. A line that cannot be bought is
   * refused, not skipped, so the customer never pays for a different cart
   * than the one on screen.
   */
  private async buyableCart(viewer: Viewer): Promise<CartView> {
    const cart = await this.cart.get(viewer);
    if (cart.items.length === 0) throw emptyCart();
    const blocked = cart.items.filter((line) => !line.available);
    if (blocked.length > 0) {
      throw outOfStock(
        blocked.map((line) => ({
          variantId: line.variantId,
          available: line.availableQuantity,
        })),
      );
    }
    return cart;
  }

  /** The viewer's cart, locked until the transaction ends. */
  private async lockedCart(tx: Tx, viewer: Viewer) {
    const token = parseGuestToken(viewer.token);
    const cart = viewer.userId
      ? await tx.cart.findUnique({ where: { userId: viewer.userId } })
      : token
        ? await tx.cart.findUnique({ where: { guestToken: token } })
        : null;
    if (!cart) throw emptyCart();
    await tx.$queryRaw`
      SELECT "id" FROM "Cart" WHERE "id" = ${cart.id}::uuid FOR UPDATE`;
    return cart;
  }

  /** A saved address of the customer, or the one typed in the request. */
  private async snapshot(
    tx: Tx,
    user: AuthUser | undefined,
    choice: AddressChoice,
  ): Promise<AddressSnapshot> {
    if (choice.kind === 'new') return snapshotOf(choice.address);
    // A guest has no saved addresses, and another person's address is not found.
    if (!user) throw addressNotFound();
    const saved = await tx.address.findFirst({
      where: { id: choice.id, userId: user.id },
    });
    if (!saved) throw addressNotFound();
    return snapshotOf(saved);
  }

  /**
   * Checks the code against the real subtotal and counts the use. The check
   * above can pass for two orders at once, so the count is one `UPDATE` that
   * only applies while the code has uses left: the last use goes to one order.
   */
  private async useCoupon(
    tx: Tx,
    code: string,
    subtotalCents: number,
  ): Promise<Coupon> {
    const coupon = assertCouponUsable(
      await tx.coupon.findUnique({ where: { code } }),
      subtotalCents,
    );
    const counted = await tx.$executeRaw`
      UPDATE "Coupon"
      SET "usedCount" = "usedCount" + 1, "updatedAt" = now()
      WHERE "id" = ${coupon.id}::uuid
        AND "isActive"
        AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
    if (counted === 0) {
      throw new UnprocessableEntityException({
        error: 'INVALID_COUPON',
        message: 'This code has been used up',
      });
    }
    return coupon;
  }

  private async usableCoupon(
    code: string,
    subtotalCents: number,
  ): Promise<Coupon> {
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    return assertCouponUsable(coupon, subtotalCents);
  }
}
