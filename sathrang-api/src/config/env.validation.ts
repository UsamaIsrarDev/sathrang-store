import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsUrl,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Every environment variable the API reads, with its rules.
 * Add new variables here so the app refuses to start when one is wrong.
 */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  CLIENT_URL?: string;

  // Required in every environment: the API cannot work without its database.
  // The message never prints the value, because it contains the password.
  @Matches(/^postgres(ql)?:\/\/\S+$/, {
    message:
      'DATABASE_URL must be a PostgreSQL connection string (postgresql://user:password@host:port/database)',
  })
  DATABASE_URL!: string;

  // Signs the short-lived access tokens. There is no default on purpose: a
  // guessable fallback secret would let anyone forge a login. Generate one with
  // `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
  @Matches(/^\S{32,}$/, {
    message:
      'JWT_ACCESS_SECRET must be a secret of at least 32 characters without spaces',
  })
  JWT_ACCESS_SECRET!: string;

  @IsInt()
  @Min(60)
  @Max(3600)
  JWT_ACCESS_TTL_SECONDS: number = 900;

  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS: number = 30;

  // `none` is for a client and an API on different sites (for example two
  // different hosting domains). Browsers only accept it on Secure cookies.
  @IsIn(['lax', 'strict', 'none'])
  COOKIE_SAME_SITE: 'lax' | 'strict' | 'none' = 'lax';

  // How many reverse proxies sit in front of the API (0 when none). The rate
  // limiter needs it to see the real visitor IP instead of the proxy's.
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY_HOPS: number = 0;
}

const DEFAULT_CLIENT_URL = 'http://localhost:3000';

export function validate(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(env, { skipMissingProperties: false });

  const messages = errors.flatMap((error) =>
    Object.values(error.constraints ?? {}),
  );

  // Outside production a local default is fine. In production the allowed
  // origin must be set on purpose, never guessed.
  if (env.NODE_ENV === NodeEnv.Production && !env.CLIENT_URL) {
    messages.push('CLIENT_URL must be set in production');
  }

  if (env.COOKIE_SAME_SITE === 'none' && env.NODE_ENV !== NodeEnv.Production) {
    messages.push(
      'COOKIE_SAME_SITE=none needs NODE_ENV=production, because the cookie must be Secure',
    );
  }

  if (messages.length > 0) {
    throw new Error(
      `Invalid environment variables:\n- ${messages.join('\n- ')}`,
    );
  }

  env.CLIENT_URL ??= DEFAULT_CLIENT_URL;
  return env;
}
