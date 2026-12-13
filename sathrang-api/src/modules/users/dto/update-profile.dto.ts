import {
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
 * Every field is optional: only the fields that are sent change.
 * `phone` and `country` can be set to `null` to clear them; the names cannot.
 * The email, role and status are not here on purpose, so they are rejected as
 * unknown fields.
 */
export class UpdateProfileDto {
  // `null` is not "missing" for a name, so it fails `IsString`.
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
  phone?: string | null;

  @IsOptional()
  @UpperCase()
  @IsISO31661Alpha2()
  country?: string | null;
}
