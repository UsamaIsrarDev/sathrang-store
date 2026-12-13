import { applyDecorators } from '@nestjs/common';
import {
  buildMessage,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import { Trim, UpperCase } from '../../../auth/dto/normalize';
import { isVariantOptions } from '../admin-product-rules';

// The largest value of a PostgreSQL integer column.
export const MAX_CENTS = 2_147_483_647;
const MAX_COUNT = 1_000_000;
const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/;

export const TitleField = () =>
  applyDecorators(Trim(), IsString(), IsNotEmpty(), MaxLength(200));

/** `null` clears the value. */
export const LongTextField = () =>
  applyDecorators(IsOptional(), Trim(), IsString(), MaxLength(10_000));

/** `null` clears the value. */
export const OriginField = () =>
  applyDecorators(IsOptional(), Trim(), IsString(), MaxLength(100));

/** Stored uppercase, so "sage-50" and "SAGE-50" cannot both exist. */
export const SkuField = () =>
  applyDecorators(
    UpperCase(),
    IsString(),
    Matches(SKU_PATTERN, {
      message:
        'sku may only contain letters, numbers, dots, underscores and hyphens',
    }),
    MaxLength(64),
  );

export const CentsField = () =>
  applyDecorators(IsInt(), Min(0), Max(MAX_CENTS));

export const CountField = () =>
  applyDecorators(IsInt(), Min(0), Max(MAX_COUNT));

/** `null` clears the options. */
export const OptionsField = () =>
  applyDecorators(
    IsOptional(),
    ValidateBy({
      name: 'isVariantOptions',
      validator: {
        validate: isVariantOptions,
        defaultMessage: buildMessage(
          (prefix) =>
            `${prefix}options must be an object of 1 to 10 short text values`,
        ),
      },
    }),
  );
