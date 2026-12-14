import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import {
  Prisma,
  type Cart,
  type ProductStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { STOCK_CAP } from '../catalog/product-view';
import {
  isPurchasable,
  lineLimit,
  MAX_LINE_QUANTITY,
  mergedQuantity,
  newGuestToken,
  parseGuestToken,
} from './cart-rules';
import type { AddCartItemDto } from './dto/add-cart-item.dto';

/** Who is asking: a logged-in user, or a guest with (maybe) a token. */
export interface Viewer {
  userId?: string;
  token?: string;
}

export interface CartLine {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productTitle: string;
  variantTitle: string;
  image: string | null;
  /** The current price. A cart keeps no price of its own. */
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  /** The variant can be bought now and the stock covers the quantity. */
  available: boolean;
  /** How many units can be bought now (at most `STOCK_CAP`), 0 if none. */
  availableQuantity: number;
}

export interface CartView {
  items: CartLine[];
  /** Units in all lines, available or not. */
  itemCount: number;
  /** The total of the available lines only: those are what checkout can buy. */
  subtotalCents: number;
  currency: string;
  /** Only for a guest cart: the token to send as `X-Cart-Token`. */
  guestToken: string | null;
}

export interface MergeAdjustment {
  variantId: string;
  /** Units the guest cart had. */
  requested: number;
  /** Units that were added to the customer's line. */
  added: number;
}

export interface MergeResult extends CartView {
  /** Lines that could not be added in full (stock or availability). */
  adjustments: MergeAdjustment[];
}

// The default of ProductVariant.currency, used when the cart has no lines.
const DEFAULT_CURRENCY = 'EUR';

type Tx = Prisma.TransactionClient;

const itemNotFound = () => new NotFoundException('Cart item not found');

function outOfStock(variantId: string, stock: number, message: string) {
  return new ConflictException({
    error: 'OUT_OF_STOCK',
    message,
    // Visitors never see the exact stock above STOCK_CAP (see product-view).
    details: [{ variantId, available: Math.min(stock, STOCK_CAP) }],
  });
}

/** The cart row stays locked until the transaction ends. */
async function lockCarts(tx: Tx, ids: string[]): Promise<void> {
  // One statement with ORDER BY locks in a fixed order, so two merges that
  // touch the same carts cannot wait for each other.
  await tx.$queryRaw`
    SELECT "id" FROM "Cart"
    WHERE "id" IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
    ORDER BY "id" FOR UPDATE`;
}

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  /** The cart, or an empty one when the visitor has none yet. */
  async get(viewer: Viewer): Promise<CartView> {
    const cart = await this.find(viewer);
    return cart ? this.view(cart) : emptyView();
  }

  /**
   * Adds units to a line. A guest without a (known) token gets a new cart and
   * a new token from here; the token a client sent is never adopted.
   */
  async add(viewer: Viewer, dto: AddCartItemDto): Promise<CartView> {
    // A customer's cart is made first (one per user, and an empty one does no
    // harm). A guest's is made inside the transaction below, so a refused add
    // (unknown variant, no stock) does not leave an empty cart nobody can find.
    const known = viewer.userId
      ? await this.findOrCreate(viewer)
      : await this.find(viewer);

    const cart = await this.prisma.$transaction(async (tx) => {
      const target =
        known ??
        (await tx.cart.create({ data: { guestToken: newGuestToken() } }));
      // One change at a time per cart: two adds of the same variant cannot both
      // pass the stock check on the old quantity.
      await lockCarts(tx, [target.id]);

      const variant = await this.variantOf(tx, dto.variantId);
      const key = {
        cartId_variantId: { cartId: target.id, variantId: dto.variantId },
      };
      const existing = await tx.cartItem.findUnique({ where: key });
      const quantity = (existing?.quantity ?? 0) + dto.quantity;
      this.assertQuantity(variant, dto.variantId, quantity);

      await tx.cartItem.upsert({
        where: key,
        create: { cartId: target.id, variantId: dto.variantId, quantity },
        update: { quantity },
      });
      return target;
    });
    return this.view(cart);
  }

  /** Sets the quantity of a line. */
  async setQuantity(
    viewer: Viewer,
    itemId: string,
    quantity: number,
  ): Promise<CartView> {
    const cart = await this.find(viewer);
    if (!cart) throw itemNotFound();

    await this.prisma.$transaction(async (tx) => {
      await lockCarts(tx, [cart.id]);
      const item = await tx.cartItem.findFirst({
        where: { id: itemId, cartId: cart.id },
      });
      if (!item) throw itemNotFound();

      const variant = await this.variantOf(tx, item.variantId);
      this.assertQuantity(variant, item.variantId, quantity);
      await tx.cartItem.update({ where: { id: item.id }, data: { quantity } });
    });
    return this.view(cart);
  }

  /** Removes one line. */
  async remove(viewer: Viewer, itemId: string): Promise<CartView> {
    const cart = await this.find(viewer);
    if (!cart) throw itemNotFound();
    const { count } = await this.prisma.cartItem.deleteMany({
      where: { id: itemId, cartId: cart.id },
    });
    if (count === 0) throw itemNotFound();
    return this.view(cart);
  }

  /** Removes every line. The cart itself (and a guest's token) stays. */
  async clear(viewer: Viewer): Promise<CartView> {
    const cart = await this.find(viewer);
    if (!cart) return emptyView();
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return this.view(cart);
  }

  /**
   * After a login: moves the guest cart's lines into the customer's cart and
   * deletes the guest cart. Safe to call again or with an unknown token: it
   * then just returns the customer's cart.
   *
   * It never fails on stock. Units that do not fit are left out and reported in
   * `adjustments`, so the customer is not blocked at login by a sold-out item.
   */
  async merge(
    userId: string,
    rawToken: string | undefined,
  ): Promise<MergeResult> {
    const token = parseGuestToken(rawToken);
    const guest = token
      ? await this.prisma.cart.findUnique({ where: { guestToken: token } })
      : null;
    const userCart = await this.findOrCreate({ userId });
    if (!guest) {
      return { ...(await this.view(userCart)), adjustments: [] };
    }

    const adjustments = await this.prisma.$transaction(async (tx) => {
      await lockCarts(tx, [guest.id, userCart.id]);

      // Read again under the lock: a second merge may have just finished.
      const guestItems = await tx.cartItem.findMany({
        where: { cartId: guest.id },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      const result: MergeAdjustment[] = [];
      for (const item of guestItems) {
        const variant = await this.variantOf(tx, item.variantId).catch(
          () => null,
        );
        const mine = await tx.cartItem.findUnique({
          where: {
            cartId_variantId: {
              cartId: userCart.id,
              variantId: item.variantId,
            },
          },
        });
        const existing = mine?.quantity ?? 0;
        const limit = variant
          ? lineLimit(isPurchasable(variant), variant.stock)
          : 0;
        const quantity = mergedQuantity(existing, item.quantity, limit);

        if (quantity > existing) {
          await tx.cartItem.upsert({
            where: {
              cartId_variantId: {
                cartId: userCart.id,
                variantId: item.variantId,
              },
            },
            create: {
              cartId: userCart.id,
              variantId: item.variantId,
              quantity,
            },
            update: { quantity },
          });
        }
        if (quantity - existing < item.quantity) {
          result.push({
            variantId: item.variantId,
            requested: item.quantity,
            added: quantity - existing,
          });
        }
      }
      // The lines go with the cart (ON DELETE CASCADE).
      await tx.cart.deleteMany({ where: { id: guest.id } });
      return result;
    });
    return { ...(await this.view(userCart)), adjustments };
  }

  // -- helpers ----------------------------------------------------------------

  /** The viewer's cart, without making one. */
  private async find({ userId, token }: Viewer): Promise<Cart | null> {
    if (userId) {
      // A logged-in user always has "the" cart of the user; a token is ignored.
      return this.prisma.cart.findUnique({ where: { userId } });
    }
    return token
      ? this.prisma.cart.findUnique({ where: { guestToken: token } })
      : null;
  }

  private async findOrCreate(viewer: Viewer): Promise<Cart> {
    const found = await this.find(viewer);
    if (found) return found;

    if (viewer.userId) {
      const { userId } = viewer;
      try {
        return await this.prisma.cart.create({ data: { userId } });
      } catch (error) {
        // Two first requests at once: the other one made it, use that one.
        if ((error as { code?: unknown } | null)?.code !== 'P2002') throw error;
        return this.prisma.cart.findUniqueOrThrow({ where: { userId } });
      }
    }
    return this.prisma.cart.create({ data: { guestToken: newGuestToken() } });
  }

  /** A variant a visitor can see: switched on, in a published product. */
  private async variantOf(tx: Tx, variantId: string) {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: {
        stock: true,
        isActive: true,
        product: { select: { status: true } },
      },
    });
    if (!variant) throw new NotFoundException('Variant not found');
    return {
      stock: variant.stock,
      isActive: variant.isActive,
      productStatus: variant.product.status,
    };
  }

  /** The rules for the new total of one line. */
  private assertQuantity(
    variant: { stock: number; isActive: boolean; productStatus: ProductStatus },
    variantId: string,
    quantity: number,
  ): void {
    if (!isPurchasable(variant)) {
      // Not found for a visitor, as in the public catalog.
      throw new NotFoundException('Variant not found');
    }
    if (quantity > MAX_LINE_QUANTITY) {
      throw new FieldValidationException(
        'quantity',
        `A cart line holds at most ${MAX_LINE_QUANTITY} units`,
      );
    }
    if (quantity > variant.stock) {
      throw outOfStock(
        variantId,
        variant.stock,
        variant.stock === 0
          ? 'This item is out of stock'
          : `Only ${Math.min(variant.stock, STOCK_CAP)} available`,
      );
    }
  }

  private async view(cart: Cart): Promise<CartView> {
    const rows = await this.prisma.cartItem.findMany({
      where: { cartId: cart.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        variant: {
          include: {
            product: {
              select: {
                id: true,
                slug: true,
                title: true,
                status: true,
                images: {
                  orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
                  take: 1,
                  select: { url: true },
                },
              },
            },
          },
        },
      },
    });

    const items = rows.map((row): CartLine => {
      const { variant } = row;
      const purchasable = isPurchasable({
        isActive: variant.isActive,
        productStatus: variant.product.status,
      });
      return {
        id: row.id,
        variantId: variant.id,
        productId: variant.product.id,
        productSlug: variant.product.slug,
        productTitle: variant.product.title,
        variantTitle: variant.title,
        image: variant.product.images[0]?.url ?? null,
        unitPriceCents: variant.priceCents,
        quantity: row.quantity,
        lineTotalCents: variant.priceCents * row.quantity,
        available: purchasable && variant.stock >= row.quantity,
        availableQuantity: Math.min(
          lineLimit(purchasable, variant.stock),
          STOCK_CAP,
        ),
      };
    });

    const first = rows[0]?.variant;
    return {
      items,
      itemCount: items.reduce((sum, line) => sum + line.quantity, 0),
      subtotalCents: items
        .filter((line) => line.available)
        .reduce((sum, line) => sum + line.lineTotalCents, 0),
      currency: first?.currency ?? DEFAULT_CURRENCY,
      guestToken: cart.guestToken,
    };
  }
}

function emptyView(): CartView {
  return {
    items: [],
    itemCount: 0,
    subtotalCents: 0,
    currency: DEFAULT_CURRENCY,
    guestToken: null,
  };
}
