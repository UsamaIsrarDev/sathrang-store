import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ProductStatus } from '../../../../generated/prisma/enums';
import { Omittable, SlugField } from './fields';
import { LongTextField, OriginField, TitleField } from './product-fields';

/** Only the fields that are sent change. A new title keeps the old slug. */
export class UpdateProductDto {
  @Omittable()
  @TitleField()
  title?: string;

  @Omittable()
  @SlugField()
  slug?: string;

  @LongTextField()
  description?: string | null;

  @OriginField()
  origin?: string | null;

  @Omittable()
  @IsUUID()
  categoryId?: string;

  /** `null` removes the brand. */
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @Omittable()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @Omittable()
  @IsBoolean()
  isFeatured?: boolean;

  @Omittable()
  @IsBoolean()
  isNew?: boolean;
}
