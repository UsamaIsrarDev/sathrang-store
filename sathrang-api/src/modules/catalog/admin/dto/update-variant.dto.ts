import { IsBoolean, IsOptional } from 'class-validator';
import { NameField, Omittable } from './fields';
import {
  CentsField,
  CountField,
  OptionsField,
  SkuField,
} from './product-fields';

/**
 * Only the fields that are sent change. There is no `stock` here: stock changes
 * only through a stock movement (`POST /admin/inventory/adjust`).
 */
export class UpdateVariantDto {
  @Omittable()
  @SkuField()
  sku?: string;

  @Omittable()
  @NameField()
  title?: string;

  /** `null` removes the options. */
  @OptionsField()
  options?: Record<string, string> | null;

  @Omittable()
  @CentsField()
  priceCents?: number;

  /** `null` ends the sale. Must be higher than the price. */
  @IsOptional()
  @CentsField()
  compareAtCents?: number | null;

  @Omittable()
  @CountField()
  weightGrams?: number;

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
