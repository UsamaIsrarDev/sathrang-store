import { IsBoolean, IsOptional } from 'class-validator';
import { NameField, Omittable } from './fields';
import {
  CentsField,
  CountField,
  OptionsField,
  SkuField,
} from './product-fields';

/** The first variant of a new product, or one added later. */
export class CreateVariantDto {
  @SkuField()
  sku!: string;

  /** "Default" when left out. */
  @Omittable()
  @NameField()
  title?: string;

  /** For example `{ "size": "50g", "scent": "Rose" }`. */
  @OptionsField()
  options?: Record<string, string> | null;

  @CentsField()
  priceCents!: number;

  /** The original price. Must be higher than `priceCents`. */
  @IsOptional()
  @CentsField()
  compareAtCents?: number | null;

  @Omittable()
  @CountField()
  weightGrams?: number;

  /** Opening stock. It is recorded as a `PURCHASE` movement. */
  @Omittable()
  @CountField()
  stock?: number;

  @Omittable()
  @CountField()
  lowStockAt?: number;

  @Omittable()
  @IsBoolean()
  isActive?: boolean;

  @Omittable()
  @CountField()
  position?: number;
}
