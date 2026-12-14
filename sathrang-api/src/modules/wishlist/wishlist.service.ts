import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductsService } from '../catalog/products.service';
import type { ProductListItem } from '../catalog/product-view';

/** One wishlist holds at most this many products. */
export const MAX_WISHLIST_ITEMS = 200;

export interface WishlistEntry extends ProductListItem {
  addedAt: Date;
}

@Injectable()
export class WishlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
  ) {}

  /**
   * The saved products, newest first. A product that is no longer visible
   * (unpublished, hidden) stays saved but is not listed, and comes back if the
   * shop shows it again.
   */
  async list(userId: string): Promise<WishlistEntry[]> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { productId: 'asc' }],
    });
    const visible = await this.products.listVisible(
      rows.map((row) => row.productId),
    );
    const addedAt = new Map(rows.map((row) => [row.productId, row.createdAt]));
    return visible.map((item) => ({
      ...item,
      addedAt: addedAt.get(item.id)!,
    }));
  }

  /** Saves a product. Saving it again changes nothing (and is not counted twice). */
  async add(userId: string, productId: string): Promise<void> {
    if ((await this.products.listVisible([productId])).length === 0) {
      throw new NotFoundException('Product not found');
    }
    await this.prisma.$transaction(async (tx) => {
      // One change at a time per user, so two adds cannot both pass the limit.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      const exists = await tx.wishlistItem.findUnique({
        where: { userId_productId: { userId, productId } },
      });
      if (exists) return;

      const count = await tx.wishlistItem.count({ where: { userId } });
      if (count >= MAX_WISHLIST_ITEMS) {
        throw new ConflictException({
          error: 'WISHLIST_LIMIT_REACHED',
          message: `You can save up to ${MAX_WISHLIST_ITEMS} products`,
        });
      }
      await tx.wishlistItem.create({ data: { userId, productId } });
    });
  }

  /** Removes a product. A product that was not saved is not an error. */
  async remove(userId: string, productId: string): Promise<void> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId, productId } });
  }
}
