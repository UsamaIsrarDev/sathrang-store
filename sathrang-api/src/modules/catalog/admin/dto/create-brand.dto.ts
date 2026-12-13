import { IsBoolean } from 'class-validator';
import {
  DescriptionField,
  ImageUrlField,
  NameField,
  Omittable,
  SlugField,
} from './fields';

export class CreateBrandDto {
  @NameField()
  name!: string;

  /** Made from the name when left out. */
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
