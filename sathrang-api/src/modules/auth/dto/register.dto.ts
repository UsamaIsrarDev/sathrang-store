import {
  IsEmail,
  IsISO31661Alpha2,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_PATTERN } from '../../../common/validation/phone';
import { NormalizeEmail, Trim, UpperCase } from './normalize';

export const PASSWORD_MIN_LENGTH = 10;
// A ceiling, so nobody can make the server hash a megabyte-long password.
export const PASSWORD_MAX_LENGTH = 128;

export class RegisterDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;

  // Never trimmed: spaces are part of a password.
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @UpperCase()
  @IsISO31661Alpha2()
  country?: string;
}
