import { IsInt, Max, Min } from 'class-validator';
import { TAX_RATE_MAX } from '../settings.types';

export class UpdateTaxDto {
  /** Hundredths of a percent: 2200 is 22%. */
  @IsInt()
  @Min(0)
  @Max(TAX_RATE_MAX)
  rateBasisPoints!: number;
}
