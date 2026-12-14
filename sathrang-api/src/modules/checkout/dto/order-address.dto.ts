import {
  IsISO31661Alpha2,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_PATTERN } from '../../../common/validation/phone';
import { Trim, UpperCase } from '../../auth/dto/normalize';

/**
 * An address typed at checkout (a guest has none saved). The same fields and
 * limits as a saved address, without a label or the default flags.
 */
export class OrderAddressDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
  phone?: string | null;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  line1: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  line2?: string | null;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode: string;

  @UpperCase()
  @IsISO31661Alpha2()
  country: string;
}
