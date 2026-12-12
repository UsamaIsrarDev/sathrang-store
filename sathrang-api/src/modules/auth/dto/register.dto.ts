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
  @Matches(/^\+?[0-9 ()-]{6,20}$/, {
    message: 'phone must be a valid phone number, for example +39 333 1234567',
  })
  phone?: string;

  @IsOptional()
  @UpperCase()
  @IsISO31661Alpha2()
  country?: string;
}
