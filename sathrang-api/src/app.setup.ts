import {
  HttpStatus,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from './config/app.config';

export const API_PREFIX = 'api/v1';

/**
 * Settings every running app needs. `main.ts` and the e2e tests both call this,
 * so tests exercise the same prefix, CORS and validation as production.
 */
export function configureApp(app: INestApplication): void {
  const { clientUrl } = app.get(ConfigService).getOrThrow<AppConfig>('app');

  app.setGlobalPrefix(API_PREFIX);

  // Only the Next.js client may call the API from a browser. Credentials are
  // allowed because the refresh token travels in an httpOnly cookie.
  app.enableCors({ origin: clientUrl, credentials: true });

  // Unknown fields are rejected, not silently dropped, and a failed validation
  // is 422 (the API contract keeps 400 for malformed requests).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
    }),
  );
}
