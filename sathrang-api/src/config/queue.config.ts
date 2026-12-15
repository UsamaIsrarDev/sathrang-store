import { registerAs } from '@nestjs/config';
import { validate } from './env.validation';

/**
 * Typed view of the job queue settings.
 * Read it with `configService.getOrThrow<QueueConfig>('queue')`.
 */
export interface QueueConfig {
  /** Without it no queue is used: jobs run inside the API, once, no retry. */
  redisUrl?: string;
}

export const queueConfig = registerAs('queue', (): QueueConfig => {
  const env = validate(process.env);
  return { redisUrl: env.REDIS_URL };
});
