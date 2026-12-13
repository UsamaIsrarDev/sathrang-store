import { registerAs } from '@nestjs/config';
import { NodeEnv, validate, type EnvironmentVariables } from './env.validation';

/**
 * Typed view of the authentication settings.
 * Read it with `configService.getOrThrow<AuthConfig>('auth')`.
 */
export interface AuthConfig {
  accessSecret: string;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  passwordResetTtlMinutes: number;
  refreshCookie: {
    name: string;
    sameSite: EnvironmentVariables['COOKIE_SAME_SITE'];
    // Always true in production. Browsers treat localhost as secure, so a
    // Secure cookie also works in local development, but plain HTTP tools do not.
    secure: boolean;
  };
}

export const REFRESH_COOKIE_NAME = 'refresh_token';

export const authConfig = registerAs('auth', (): AuthConfig => {
  const env = validate(process.env);
  return {
    accessSecret: env.JWT_ACCESS_SECRET,
    accessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
    refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    passwordResetTtlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
    refreshCookie: {
      name: REFRESH_COOKIE_NAME,
      sameSite: env.COOKIE_SAME_SITE,
      secure: env.NODE_ENV === NodeEnv.Production,
    },
  };
});
