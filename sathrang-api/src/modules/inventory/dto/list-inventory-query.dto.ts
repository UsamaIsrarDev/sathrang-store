import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

/** `?flag=true` and `?flag=false`. Anything else stays a string and fails. */
function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListInventoryQueryDto extends PaginationQueryDto {
  /** Matches the SKU, the variant title or the product title. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  // PostgreSQL cannot store the NUL character and would fail with a 500.
  @NotContains('\0', { message: 'search contains invalid characters' })
  search?: string;

  /** `true`: only active variants at or below their low-stock level. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  lowStock?: boolean;

  @IsOptional()
  @IsUUID()
  productId?: string;
}
