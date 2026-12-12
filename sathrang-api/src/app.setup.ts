import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { validationExceptionFactory } from './common/pipes/validation-exception.factory';
import type { AppConfig } from './config/app.config';

export const API_PREFIX = 'api/v1';

/**
 * Settings every running app needs. `main.ts` and the e2e tests both call this,
 * so tests exercise the same prefix, CORS and validation as production.
 */
export function configureApp(app: INestApplication): void {
  const { clientUrl } = app.get(ConfigService).getOrThrow<AppConfig>('app');

  app.setGlobalPrefix(API_PREFIX);

  // Every request gets an id first, so even a CORS or parsing error has one.
  app.use(requestIdMiddleware);

  // Only the Next.js client may call the API from a browser. Credentials are
  // allowed because the refresh token travels in an httpOnly cookie. The
  // request id is exposed so the client can show it in a "contact support" note.
  app.enableCors({
    origin: clientUrl,
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  });

  // Unknown fields are rejected, not silently dropped, and a failed validation
  // is 422 with a `details` list (the API contract keeps 400 for malformed
  // requests).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
}
