import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  DescriptionField,
  ImageUrlField,
  NameField,
  Omittable,
  SlugField,
} from './fields';

/** Only the fields that are sent change. A new name keeps the old slug. */
export class UpdateCategoryDto {
  @Omittable()
  @NameField()
  name?: string;

  @Omittable()
  @SlugField()
  slug?: string;

  @DescriptionField()
  description?: string | null;

  @ImageUrlField()
  imageUrl?: string | null;

  /** `null` moves the category to the top level. */
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @Omittable()
  @IsInt()
  @Min(0)
  @Max(10_000)
  position?: number;

  @Omittable()
  @IsBoolean()
  isActive?: boolean;
}
