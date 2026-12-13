import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';
import { MAX_PRODUCT_IMAGES } from '../product-image-rules';

export class ReorderImagesDto {
  /** Every image of the product, once, in the order they should show. */
  @IsArray()
  @ArrayMaxSize(MAX_PRODUCT_IMAGES)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  imageIds!: string[];
}
