import { IsOptional, IsString, MaxLength, NotContains } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class ListCouponsQueryDto extends PaginationQueryDto {
  /** Matches any part of the code, ignoring case. */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  // PostgreSQL cannot store the NUL character and would fail with a 500.
  @NotContains('\0', { message: 'search contains invalid characters' })
  search?: string;
}
