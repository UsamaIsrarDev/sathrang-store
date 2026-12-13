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

export class CreateCategoryDto {
  @NameField()
  name!: string;

  /** Made from the name when left out. */
  @Omittable()
  @SlugField()
  slug?: string;

  @DescriptionField()
  description?: string | null;

  @ImageUrlField()
  imageUrl?: string | null;

  /** Left out or `null` for a top-level category. */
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
