import { applyDecorators } from '@nestjs/common';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../../auth/dto/normalize';
import { SLUG_MAX, SLUG_MESSAGE, SLUG_PATTERN } from '../../slug';

/** May be left out, but `null` is rejected (unlike `@IsOptional()`). */
export const Omittable = () => ValidateIf((_, value) => value !== undefined);

export const NameField = () =>
  applyDecorators(Trim(), IsString(), IsNotEmpty(), MaxLength(100));

export const SlugField = () =>
  applyDecorators(
    Matches(SLUG_PATTERN, { message: SLUG_MESSAGE }),
    MaxLength(SLUG_MAX),
  );

/** `null` clears the value. */
export const DescriptionField = () =>
  applyDecorators(IsOptional(), Trim(), IsString(), MaxLength(2000));

/** An http(s) address, or `null` to clear it. */
export const ImageUrlField = () =>
  applyDecorators(
    IsOptional(),
    IsUrl({ protocols: ['http', 'https'], require_protocol: true }),
    MaxLength(2000),
  );
