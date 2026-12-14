import { IsBoolean, IsEnum, IsOptional, Matches } from 'class-validator';
import { CouponType } from '../../../generated/prisma/client';
import { UpperCase } from '../../auth/dto/normalize';
import { Omittable } from '../../catalog/admin/dto/fields';
import { CountField, MomentField } from './fields';

export class CreateCouponDto {
  @UpperCase()
  @Matches(/^[A-Z0-9_-]{3,32}$/, {
    message: 'code must be 3 to 32 letters, digits, "-" or "_"',
  })
  code!: string;

  @IsEnum(CouponType)
  type!: CouponType;

  /** Percent (1 to 100) or cents, depending on `type`. */
  @CountField(1)
  value!: number;

  @Omittable()
  @CountField(0)
  minSubtotalCents?: number;

  /** `null` or left out means unlimited. */
  @IsOptional()
  @CountField(1)
  maxUses?: number | null;

  @MomentField()
  startsAt?: string | null;

  @MomentField()
  expiresAt?: string | null;

  @Omittable()
  @IsBoolean()
  isActive?: boolean;
}
