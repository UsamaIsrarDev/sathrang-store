import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { validationExceptionFactory } from './common/pipes/validation-exception.factory';
import type { AppConfig } from './config/app.config';

export const API_PREFIX = 'api/v1';

/**
 * Settings every running app needs. `main.ts` and the e2e tests both call this,
 * so tests exercise the same prefix, CORS and validation as production.
 */
export function configureApp(app: INestApplication): void {
  const { clientUrl, trustProxyHops } = app
    .get(ConfigService)
    .getOrThrow<AppConfig>('app');

  app.setGlobalPrefix(API_PREFIX);

  // Behind a reverse proxy every request seems to come from the proxy, which
  // would put all visitors in one rate-limit bucket. With 0 hops the
  // X-Forwarded-For header is ignored, so a visitor cannot fake an address.
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  }

  // Every request gets an id first, so even a CORS or parsing error has one.
  app.use(requestIdMiddleware);

  // Makes `req.cookies` available (the refresh token travels in a cookie).
  app.use(cookieParser());

  // Only the Next.js client may call the API from a browser. Credentials are
  // allowed because the refresh token travels in an httpOnly cookie. The
  // request id is exposed so the client can show it in a "contact support" note.
  app.enableCors({
    origin: clientUrl,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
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
