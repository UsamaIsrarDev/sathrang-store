import { IsInt, Max, Min, ValidateIf } from 'class-validator';
import { SETTING_AMOUNT_MAX } from '../settings.types';

/** A `PUT` replaces the whole setting, so both fields are required. */
export class UpdateShippingDto {
  @IsInt()
  @Min(0)
  @Max(SETTING_AMOUNT_MAX)
  flatRateCents!: number;

  /** `null` turns free shipping off. Leaving the field out is an error. */
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(SETTING_AMOUNT_MAX)
  freeOverCents!: number | null;
}
