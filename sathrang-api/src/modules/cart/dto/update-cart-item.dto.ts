import { IsInt, Max, Min } from 'class-validator';
import { MAX_LINE_QUANTITY } from '../cart-rules';

export class UpdateCartItemDto {
  /** The new total of the line. To remove it, use DELETE. */
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}
