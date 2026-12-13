import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { ProductStatus } from '../../../../generated/prisma/enums';

export class ListAdminProductsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  /** Matches the title, the slug or the SKU of any variant. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  // PostgreSQL cannot store the NUL character and would fail with a 500.
  @NotContains('\0', { message: 'search contains invalid characters' })
  search?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  brandId?: string;
}
