import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Every route needs a login by default. `@Public()` opens one route (or a whole
 * controller) to everybody, with or without a token.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
