import { IsString, MaxLength } from 'class-validator';
import { UpperCase } from '../../auth/dto/normalize';
import { Omittable } from '../../catalog/admin/dto/fields';

export class QuoteDto {
  @Omittable()
  @UpperCase()
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}
