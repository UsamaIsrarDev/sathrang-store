import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { FieldValidationException } from '../../../common/exceptions/field-validation.exception';
import type { Prisma, ProductImage } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ObjectStorage } from '../../media/object-storage';
import type { AttachImageDto } from './dto/attach-image.dto';
import { lockProduct } from './product-lock';
import { insertAt, isSameSet, MAX_PRODUCT_IMAGES } from './product-image-rules';

const ORDER = [
  { position: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ProductImageOrderByWithRelationInput[];
const notFound = () => new NotFoundException('Image not found');

type Placed = { id: string; position: number };

/** Gives the images the positions 0, 1, 2... in this order. */
async function renumber(
  tx: Prisma.TransactionClient,
  order: readonly string[],
  current: readonly Placed[],
): Promise<void> {
  const positions = new Map(current.map((image) => [image.id, image.position]));
  for (const [index, id] of order.entries()) {
    if (positions.get(id) !== index) {
      await tx.productImage.update({
        where: { id },
        data: { position: index },
      });
    }
  }
}

@Injectable()
export class AdminImagesService {
  private readonly logger = new Logger(AdminImagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  /** Attaches an uploaded image. The others keep their order. */
  async attach(productId: string, dto: AttachImageDto): Promise<ProductImage> {
    // Only addresses that POST /admin/media gave out. Any other URL could point
    // anywhere (a tracker, or another site's file we would later "delete").
    if (!this.storage.keyFor(dto.url)) {
      throw new FieldValidationException(
        'url',
        'Upload the image with POST /admin/media and send the address it returns',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      await lockProduct(tx, productId);
      const images = await tx.productImage.findMany({
        where: { productId },
        orderBy: ORDER,
        select: { id: true, url: true, position: true },
      });
      if (images.length >= MAX_PRODUCT_IMAGES) {
        throw new FieldValidationException(
          'url',
          `A product can have at most ${MAX_PRODUCT_IMAGES} images`,
        );
      }
      if (images.some((image) => image.url === dto.url)) {
        throw new ConflictException('This image is already on the product');
      }
      const created = await tx.productImage.create({
        data: {
          productId,
          url: dto.url,
          alt: dto.alt ?? null,
          position: images.length,
        },
      });
      const order = insertAt(
        images.map((image) => image.id),
        created.id,
        dto.position,
      );
      await renumber(tx, order, [...images, created]);
      return tx.productImage.findUniqueOrThrow({ where: { id: created.id } });
    });
  }

  /** Sets the order of the images. The list must name every image once. */
  async reorder(
    productId: string,
    imageIds: readonly string[],
  ): Promise<ProductImage[]> {
    return this.prisma.$transaction(async (tx) => {
      await lockProduct(tx, productId);
      const images = await tx.productImage.findMany({
        where: { productId },
        orderBy: ORDER,
        select: { id: true, position: true },
      });
      if (
        !isSameSet(
          images.map((image) => image.id),
          imageIds,
        )
      ) {
        throw new FieldValidationException(
          'imageIds',
          'Send every image of the product exactly once',
        );
      }
      await renumber(tx, imageIds, images);
      return tx.productImage.findMany({ where: { productId }, orderBy: ORDER });
    });
  }

  /** Removes the image, closes the gap, then frees the file if nobody uses it. */
  async remove(id: string): Promise<void> {
    const url = await this.prisma.$transaction(async (tx) => {
      const found = await tx.productImage.findUnique({
        where: { id },
        select: { productId: true },
      });
      if (!found) throw notFound();
      await lockProduct(tx, found.productId);
      // Read again: it may have been deleted while this waited for the lock.
      const image = await tx.productImage.findUnique({ where: { id } });
      if (!image) throw notFound();

      await tx.productImage.delete({ where: { id } });
      const rest = await tx.productImage.findMany({
        where: { productId: image.productId },
        orderBy: ORDER,
        select: { id: true, position: true },
      });
      await renumber(
        tx,
        rest.map((item) => item.id),
        rest,
      );
      return image.url;
    });
    await this.release([url]);
  }

  /**
   * Deletes the stored file behind each address that no image, brand or
   * category uses any more. The database change is already done, so a storage
   * failure is logged and not raised: a leftover file costs a little space,
   * while failing here would show an error for a delete that worked.
   */
  async release(urls: readonly string[]): Promise<void> {
    for (const url of new Set(urls)) {
      const key = this.storage.keyFor(url);
      if (!key || (await this.isUsed(url))) continue;
      try {
        await this.storage.remove(key);
      } catch (error) {
        this.logger.warn(
          `Left ${key} in storage: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
  }

  private async isUsed(url: string): Promise<boolean> {
    const [images, brands, categories] = await Promise.all([
      this.prisma.productImage.count({ where: { url } }),
      this.prisma.brand.count({ where: { logoUrl: url } }),
      this.prisma.category.count({ where: { imageUrl: url } }),
    ]);
    return images + brands + categories > 0;
  }
}
