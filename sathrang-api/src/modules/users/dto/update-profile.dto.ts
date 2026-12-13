import {
  IsISO31661Alpha2,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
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
  @Matches(/^\+?[0-9 ()-]{6,20}$/, {
    message: 'phone must be a valid phone number, for example +39 333 1234567',
  })
  phone?: string | null;

  @IsOptional()
  @UpperCase()
  @IsISO31661Alpha2()
  country?: string | null;
}
