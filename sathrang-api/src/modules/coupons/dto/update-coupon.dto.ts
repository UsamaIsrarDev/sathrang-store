import { IsBoolean, IsOptional } from 'class-validator';
import { Omittable } from '../../catalog/admin/dto/fields';
import { CountField, MomentField } from './fields';

/**
 * Only the fields that are sent change. `code` and `type` are left out on
 * purpose: customers already hold the code, so a different offer is a new coupon.
 */
export class UpdateCouponDto {
  @Omittable()
  @CountField(1)
  value?: number;

  @Omittable()
  @CountField(0)
  minSubtotalCents?: number;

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
