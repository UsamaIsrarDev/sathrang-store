import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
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

  // How long a password reset link works, in minutes.
  @IsInt()
  @Min(5)
  @Max(1440)
  PASSWORD_RESET_TTL_MINUTES: number = 60;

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

  // Outgoing email (SMTP). Without MAIL_HOST nothing is sent: outside
  // production the message is only written to the log, which is enough to
  // develop the reset flow. Production must have a real mail server.
  @IsOptional()
  @Matches(/^[^\s/:]+$/, {
    message: 'MAIL_HOST must be a host name without a protocol or port',
  })
  MAIL_HOST?: string;

  // 465 uses TLS from the start; other ports (587) upgrade to TLS when the
  // server offers it.
  @IsInt()
  @Min(1)
  @Max(65535)
  MAIL_PORT: number = 587;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  MAIL_USER?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  MAIL_PASSWORD?: string;

  // The sender, for example `Sathrang <no-reply@example.com>`. No line breaks,
  // because the value ends up in an email header.
  @Matches(/^[^\r\n]{3,200}$/, {
    message: 'MAIL_FROM must be a single line of 3 to 200 characters',
  })
  MAIL_FROM: string = 'Sathrang <no-reply@sathrang.local>';

  // Redis, for the email queue. Without it (development, tests) order emails
  // are sent inside the API process, with no retry. Production needs it.
  @IsOptional()
  @Matches(/^rediss?:\/\/\S+$/, {
    message:
      'REDIS_URL must be a Redis connection string (redis://host:port, or rediss:// for TLS)',
  })
  REDIS_URL?: string;

  // Image storage (AWS S3, or any S3-compatible service). Without S3_BUCKET
  // the API still runs, but an image upload answers 503. Production needs it.
  @IsOptional()
  @Matches(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, {
    message:
      'S3_BUCKET must be a valid bucket name (lowercase, 3 to 63 characters)',
  })
  S3_BUCKET?: string;

  @Matches(/^[a-z0-9-]{3,30}$/, {
    message: 'S3_REGION must look like eu-central-1',
  })
  S3_REGION: string = 'us-east-1';

  // Only for an S3-compatible service (MinIO, Cloudflare R2). Leave it out for AWS.
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  S3_ENDPOINT?: string;

  // Both or neither. Without them the AWS default credentials are used
  // (an IAM role in production), which is the safer choice.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  S3_ACCESS_KEY_ID?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  S3_SECRET_ACCESS_KEY?: string;

  // The public address that serves the bucket, for example a CloudFront
  // domain. Without it the bucket's own address is used.
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  S3_PUBLIC_URL?: string;

  // How long an order may wait for its payment before it is cancelled and its
  // stock is returned. Long enough for a slow bank page, short enough that a
  // abandoned checkout does not hold stock for a day.
  @IsInt()
  @Min(5)
  @Max(1440)
  ORDER_EXPIRY_MINUTES: number = 30;

  // Stripe, from the dashboard (Developers > API keys). Without them the API
  // still runs, but placing an order answers 503, because an order that
  // cannot be paid must not take stock. Both are required in production.
  @IsOptional()
  @Matches(/^(sk|rk)_(test|live)_\S{8,}$/, {
    message:
      'STRIPE_SECRET_KEY must be a Stripe secret key (sk_test_... or sk_live_...)',
  })
  STRIPE_SECRET_KEY?: string;

  // The signing secret of the webhook endpoint (starts with whsec_). It is not
  // the API key: it proves that a webhook really comes from Stripe.
  @IsOptional()
  @Matches(/^whsec_\S{8,}$/, {
    message:
      'STRIPE_WEBHOOK_SECRET must be a Stripe signing secret (whsec_...)',
  })
  STRIPE_WEBHOOK_SECRET?: string;
}

const DEFAULT_CLIENT_URL = 'http://localhost:3000';

// `MAIL_HOST=` left empty in a .env file means "not set", not "an empty host".
// The same goes for the optional image storage values.
const OPTIONAL_KEYS = [
  'MAIL_HOST',
  'MAIL_USER',
  'MAIL_PASSWORD',
  'MAIL_FROM',
  'REDIS_URL',
  'S3_BUCKET',
  'S3_REGION',
  'S3_ENDPOINT',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_PUBLIC_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
] as const;

function withoutEmptyValues(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned = { ...config };
  for (const key of OPTIONAL_KEYS) {
    if (cleaned[key] === '') {
      delete cleaned[key];
    }
  }
  return cleaned;
}

export function validate(
  rawConfig: Record<string, unknown>,
): EnvironmentVariables {
  const config = withoutEmptyValues(rawConfig);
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

  if (env.NODE_ENV === NodeEnv.Production) {
    if (!env.MAIL_HOST) {
      messages.push(
        'MAIL_HOST must be set in production, or password reset emails cannot be sent',
      );
    }
    if (!config['MAIL_FROM']) {
      messages.push('MAIL_FROM must be set in production');
    }
  }

  if (env.NODE_ENV === NodeEnv.Production && !env.REDIS_URL) {
    messages.push(
      'REDIS_URL must be set in production, or order emails are not retried when the mail server is down',
    );
  }

  if (env.NODE_ENV === NodeEnv.Production && !env.S3_BUCKET) {
    messages.push(
      'S3_BUCKET must be set in production, or product images cannot be uploaded',
    );
  }

  if (env.NODE_ENV === NodeEnv.Production) {
    if (!env.STRIPE_SECRET_KEY) {
      messages.push(
        'STRIPE_SECRET_KEY must be set in production, or no order can be paid',
      );
    }
    if (!env.STRIPE_WEBHOOK_SECRET) {
      messages.push(
        'STRIPE_WEBHOOK_SECRET must be set in production, or paid orders are never confirmed',
      );
    }
  }

  // A live key in a development or test run would charge real cards.
  if (
    env.NODE_ENV !== NodeEnv.Production &&
    env.STRIPE_SECRET_KEY?.includes('_live_')
  ) {
    messages.push(
      'STRIPE_SECRET_KEY is a live key: use a test key (sk_test_...) outside production',
    );
  }

  if (Boolean(env.S3_ACCESS_KEY_ID) !== Boolean(env.S3_SECRET_ACCESS_KEY)) {
    messages.push(
      'S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together',
    );
  }

  // A user without a password (or the reverse) is a half-configured server.
  if (Boolean(env.MAIL_USER) !== Boolean(env.MAIL_PASSWORD)) {
    messages.push('MAIL_USER and MAIL_PASSWORD must be set together');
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
