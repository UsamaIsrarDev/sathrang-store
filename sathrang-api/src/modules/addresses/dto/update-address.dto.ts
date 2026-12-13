import {
  IsBoolean,
  IsISO31661Alpha2,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_PATTERN } from '../../../common/validation/phone';
import { Trim, UpperCase } from '../../auth/dto/normalize';

/**
 * Every field is optional: only the fields that are sent change. `label`,
 * `phone`, `line2` and `region` can be set to `null` to clear them; the
 * fields an address cannot do without cannot.
 */
export class UpdateAddressDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(50)
  label?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
  phone?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  line1?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  line2?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode?: string;

  @ValidateIf((_, value) => value !== undefined)
  @UpperCase()
  @IsISO31661Alpha2()
  country?: string;

  // `true` makes this the default and moves it from the old one. `false` on
  // the current default is refused: pick another address as the default.
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isDefaultShipping?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isDefaultBilling?: boolean;
}
