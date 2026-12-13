import {
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../../auth/dto/normalize';
import { MAX_PRODUCT_IMAGES } from '../product-image-rules';
import { Omittable } from './fields';

export class AttachImageDto {
  /** The address that `POST /admin/media` returned. */
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false,
  })
  @MaxLength(2000)
  url!: string;

  /** Describes the image for screen readers. `null` or left out means none. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  alt?: string | null;

  /** Where the image goes, counting from 0. Last when left out. */
  @Omittable()
  @IsInt()
  @Min(0)
  @Max(MAX_PRODUCT_IMAGES - 1)
  position?: number;
}
