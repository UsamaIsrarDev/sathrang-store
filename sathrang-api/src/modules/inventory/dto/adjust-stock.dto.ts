import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../auth/dto/normalize';
import { MANUAL_TYPES, MAX_STOCK, type ManualType } from '../inventory-rules';

export class AdjustStockDto {
  @IsUUID()
  variantId!: string;

  /** Signed: `-3` removes three units, `5` adds five. Never 0. */
  @IsInt()
  @Min(-MAX_STOCK)
  @Max(MAX_STOCK)
  quantity!: number;

  /** `ADJUSTMENT` when left out. `SALE` belongs to orders and is refused. */
  @IsIn(MANUAL_TYPES)
  type: ManualType = 'ADJUSTMENT';

  /** The reason. Required for an `ADJUSTMENT`. `null` means none. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  note?: string | null;
}
