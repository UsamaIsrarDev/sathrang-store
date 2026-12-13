import { IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './register.dto';

export class ResetPasswordDto {
  // Only "something that is not absurdly long". Whether it is a real token is
  // decided by the lookup, which answers every bad token the same way.
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  token: string;

  // Never trimmed: spaces are part of a password.
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  newPassword: string;
}
