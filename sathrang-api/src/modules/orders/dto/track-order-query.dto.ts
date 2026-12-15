import { Type } from 'class-transformer';
import { IsEmail, IsInt, Max, MaxLength, Min } from 'class-validator';
import { NormalizeEmail } from '../../auth/dto/normalize';

export class TrackOrderQueryDto {
  // The column is a 32-bit integer: a larger number would fail in the database.
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  number: number;

  /** Stored lowercase, so the check ignores the case the customer typed. */
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;
}
