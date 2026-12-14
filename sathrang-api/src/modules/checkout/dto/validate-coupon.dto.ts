import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { UpperCase } from '../../auth/dto/normalize';

export class ValidateCouponDto {
  @UpperCase()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;
}
