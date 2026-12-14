import { applyDecorators } from '@nestjs/common';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

/** Largest amount of money or count an admin can enter. Fits an `Int`. */
export const COUPON_NUMBER_MAX = 100_000_000;

export const CountField = (min: number) =>
  applyDecorators(IsInt(), Min(min), Max(COUPON_NUMBER_MAX));

/**
 * A moment in time with its time zone, or `null` for no limit. Without the zone
 * the same text would mean a different moment on every server.
 */
export const MomentField = () =>
  applyDecorators(
    IsOptional(),
    IsISO8601({ strict: true }),
    Matches(/T.+(Z|[+-]\d{2}:\d{2})$/, {
      message: '$property needs a time and a time zone',
    }),
  );
