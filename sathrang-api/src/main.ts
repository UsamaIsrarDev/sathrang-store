import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { AppConfig } from './config/app.config';

async function bootstrap() {
  // `rawBody` keeps the exact bytes of each request: a Stripe webhook is signed
  // over them, and parsed JSON would not match the signature.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app);
  // Run onModuleDestroy (closes the database connection) on Ctrl+C or SIGTERM.
  app.enableShutdownHooks();
  const { port } = app.get(ConfigService).getOrThrow<AppConfig>('app');
  await app.listen(port);
}
void bootstrap();
