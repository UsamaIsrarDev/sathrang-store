import { IsBoolean } from 'class-validator';
import {
  DescriptionField,
  ImageUrlField,
  NameField,
  Omittable,
  SlugField,
} from './fields';

/** Only the fields that are sent change. A new name keeps the old slug. */
export class UpdateBrandDto {
  @Omittable()
  @NameField()
  name?: string;

  @Omittable()
  @SlugField()
  slug?: string;

  @DescriptionField()
  description?: string | null;

  @ImageUrlField()
  logoUrl?: string | null;

  @Omittable()
  @IsBoolean()
  isActive?: boolean;
}
