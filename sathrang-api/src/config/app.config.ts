import { registerAs } from '@nestjs/config';
import { type EnvironmentVariables, validate } from './env.validation';

/**
 * Typed view of the validated environment.
 * Read it with `configService.get<AppConfig>('app')`.
 */
export interface AppConfig {
  nodeEnv: EnvironmentVariables['NODE_ENV'];
  port: number;
  clientUrl: string;
  trustProxyHops: number;
}

export const appConfig = registerAs('app', (): AppConfig => {
  const env = validate(process.env);
  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    clientUrl: env.CLIENT_URL as string,
    trustProxyHops: env.TRUST_PROXY_HOPS,
  };
});
