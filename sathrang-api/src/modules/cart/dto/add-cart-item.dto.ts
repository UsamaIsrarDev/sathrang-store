import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { MAX_LINE_QUANTITY } from '../cart-rules';

export class AddCartItemDto {
  @IsUUID()
  variantId!: string;

  /** Units to add to the line (not the new total). */
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}
