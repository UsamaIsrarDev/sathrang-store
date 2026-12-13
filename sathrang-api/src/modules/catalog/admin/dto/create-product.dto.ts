import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { ProductStatus } from '../../../../generated/prisma/enums';
import { CreateVariantDto } from './create-variant.dto';
import { Omittable, SlugField } from './fields';
import { LongTextField, OriginField, TitleField } from './product-fields';

export class CreateProductDto {
  @TitleField()
  title!: string;

  /** Made from the title when left out. */
  @Omittable()
  @SlugField()
  slug?: string;

  @LongTextField()
  description?: string | null;

  @OriginField()
  origin?: string | null;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  /** `DRAFT` when left out. */
  @Omittable()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @Omittable()
  @IsBoolean()
  isFeatured?: boolean;

  @Omittable()
  @IsBoolean()
  isNew?: boolean;

  /** A product always has at least one variant. */
  @IsDefined()
  @ValidateNested()
  @Type(() => CreateVariantDto)
  variant!: CreateVariantDto;
}
