import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../auth/dto/normalize';

export class RefundOrderDto {
  /** Shown to staff in the history. A short default is used when left out. */
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note?: string;
}
