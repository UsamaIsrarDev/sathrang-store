import { NodeEnv, validate } from './env.validation';

// A valid base. Each test adds or changes only what it wants to check.
const DATABASE_URL =
  'postgresql://sathrang:sathrang_dev_password@localhost:5432/sathrang';
const JWT_ACCESS_SECRET = 'test-only-secret-that-is-at-least-32-chars';
const base = { DATABASE_URL, JWT_ACCESS_SECRET };
// What production needs on top of `base`: a mail server and an image bucket.
const mail = {
  MAIL_HOST: 'smtp.example.com',
  MAIL_FROM: 'Sathrang <no-reply@example.com>',
};
const storage = { S3_BUCKET: 'sathrang-media' };
const queue = { REDIS_URL: 'redis://localhost:6379' };
const stripe = {
  STRIPE_SECRET_KEY: 'sk_live_abcdefgh12345678',
  STRIPE_WEBHOOK_SECRET: 'whsec_abcdefgh12345678',
};

describe('validate (environment variables)', () => {
  it('applies defaults when nothing is set', () => {
    const env = validate({ ...base });
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.PORT).toBe(4000);
    expect(env.CLIENT_URL).toBe('http://localhost:3000');
  });

  it('converts PORT from a string to a number', () => {
    expect(validate({ ...base, PORT: '5000' }).PORT).toBe(5000);
  });

  it('accepts a localhost CLIENT_URL', () => {
    const env = validate({ ...base, CLIENT_URL: 'http://localhost:3001' });
    expect(env.CLIENT_URL).toBe('http://localhost:3001');
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validate({ ...base, NODE_ENV: 'staging' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT outside 1-65535', () => {
    expect(() => validate({ ...base, PORT: '70000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT that is not a number', () => {
    expect(() => validate({ ...base, PORT: 'abc' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a CLIENT_URL without a protocol', () => {
    expect(() => validate({ ...base, CLIENT_URL: 'localhost:3000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('requires CLIENT_URL in production', () => {
    expect(() => validate({ ...base, NODE_ENV: 'production' })).toThrow(
      /CLIENT_URL must be set in production/,
    );
  });

  it('accepts production when CLIENT_URL is set', () => {
    const env = validate({
      ...base,
      ...mail,
      ...storage,
      ...stripe,
      ...queue,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://shop.example.com',
    });
    expect(env.NODE_ENV).toBe(NodeEnv.Production);
  });

  it('keeps the DATABASE_URL it is given', () => {
    expect(validate({ ...base }).DATABASE_URL).toBe(DATABASE_URL);
  });

  it('requires DATABASE_URL', () => {
    expect(() => validate({})).toThrow(/DATABASE_URL must be a PostgreSQL/);
  });

  it('rejects an empty DATABASE_URL', () => {
    expect(() => validate({ DATABASE_URL: '' })).toThrow(
      /DATABASE_URL must be a PostgreSQL/,
    );
  });

  it('rejects a DATABASE_URL that is not PostgreSQL', () => {
    expect(() =>
      validate({ DATABASE_URL: 'mysql://u:p@localhost/db' }),
    ).toThrow(/DATABASE_URL must be a PostgreSQL/);
  });

  it('does not print the DATABASE_URL value in the error', () => {
    let message = '';
    try {
      validate({ DATABASE_URL: 'mysql://user:secret-pass@localhost/db' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('DATABASE_URL must be a PostgreSQL');
    expect(message).not.toContain('secret-pass');
  });

  describe('authentication settings', () => {
    it('applies the auth defaults', () => {
      const env = validate({ ...base });
      expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
      expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(30);
      expect(env.COOKIE_SAME_SITE).toBe('lax');
      expect(env.TRUST_PROXY_HOPS).toBe(0);
    });

    it('requires JWT_ACCESS_SECRET', () => {
      expect(() => validate({ DATABASE_URL })).toThrow(
        /JWT_ACCESS_SECRET must be a secret of at least 32 characters/,
      );
    });

    it('rejects a short JWT_ACCESS_SECRET without printing it', () => {
      let message = '';
      try {
        validate({ DATABASE_URL, JWT_ACCESS_SECRET: 'tiny-secret-value' });
      } catch (error) {
        message = (error as Error).message;
      }

      expect(message).toContain('JWT_ACCESS_SECRET');
      expect(message).not.toContain('tiny-secret-value');
    });

    it('rejects a JWT_ACCESS_SECRET with spaces', () => {
      expect(() =>
        validate({
          ...base,
          JWT_ACCESS_SECRET: 'a secret with spaces '.repeat(3),
        }),
      ).toThrow(/JWT_ACCESS_SECRET/);
    });

    it('converts and bounds the token lifetimes', () => {
      const env = validate({
        ...base,
        JWT_ACCESS_TTL_SECONDS: '600',
        REFRESH_TOKEN_TTL_DAYS: '7',
      });
      expect(env.JWT_ACCESS_TTL_SECONDS).toBe(600);
      expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(7);
      expect(() => validate({ ...base, JWT_ACCESS_TTL_SECONDS: '10' })).toThrow(
        /Invalid environment variables/,
      );
      expect(() =>
        validate({ ...base, REFRESH_TOKEN_TTL_DAYS: '365' }),
      ).toThrow(/Invalid environment variables/);
    });

    it('rejects an unknown COOKIE_SAME_SITE', () => {
      expect(() => validate({ ...base, COOKIE_SAME_SITE: 'maybe' })).toThrow(
        /Invalid environment variables/,
      );
    });

    it('allows COOKIE_SAME_SITE=none only in production', () => {
      expect(() => validate({ ...base, COOKIE_SAME_SITE: 'none' })).toThrow(
        /COOKIE_SAME_SITE=none needs NODE_ENV=production/,
      );
      const env = validate({
        ...base,
        ...mail,
        ...storage,
        ...stripe,
        ...queue,
        NODE_ENV: 'production',
        CLIENT_URL: 'https://shop.example.com',
        COOKIE_SAME_SITE: 'none',
      });
      expect(env.COOKIE_SAME_SITE).toBe('none');
    });

    it('bounds PASSWORD_RESET_TTL_MINUTES', () => {
      expect(validate({ ...base }).PASSWORD_RESET_TTL_MINUTES).toBe(60);
      expect(
        validate({ ...base, PASSWORD_RESET_TTL_MINUTES: '15' })
          .PASSWORD_RESET_TTL_MINUTES,
      ).toBe(15);
      for (const bad of ['4', '1441', 'soon']) {
        expect(() =>
          validate({ ...base, PASSWORD_RESET_TTL_MINUTES: bad }),
        ).toThrow(/Invalid environment variables/);
      }
    });

    it('bounds TRUST_PROXY_HOPS', () => {
      expect(
        validate({ ...base, TRUST_PROXY_HOPS: '1' }).TRUST_PROXY_HOPS,
      ).toBe(1);
      expect(() => validate({ ...base, TRUST_PROXY_HOPS: '-1' })).toThrow(
        /Invalid environment variables/,
      );
      expect(() => validate({ ...base, TRUST_PROXY_HOPS: '9' })).toThrow(
        /Invalid environment variables/,
      );
    });
  });

  describe('mail settings', () => {
    it('lets development run without a mail server', () => {
      const env = validate({ ...base });
      expect(env.MAIL_HOST).toBeUndefined();
      expect(env.MAIL_PORT).toBe(587);
      expect(env.MAIL_FROM).toBe('Sathrang <no-reply@sathrang.local>');
    });

    it('treats an empty value in a .env file as not set', () => {
      const env = validate({
        ...base,
        MAIL_HOST: '',
        MAIL_USER: '',
        MAIL_PASSWORD: '',
        MAIL_FROM: '',
      });
      expect(env.MAIL_HOST).toBeUndefined();
      expect(env.MAIL_FROM).toBe('Sathrang <no-reply@sathrang.local>');
    });

    it('requires MAIL_HOST and MAIL_FROM in production', () => {
      const production = {
        ...base,
        NODE_ENV: 'production',
        CLIENT_URL: 'https://shop.example.com',
      };
      expect(() => validate(production)).toThrow(/MAIL_HOST must be set/);
      expect(() =>
        validate({ ...production, MAIL_HOST: 'smtp.example.com' }),
      ).toThrow(/MAIL_FROM must be set in production/);
      expect(
        validate({
          ...production,
          ...mail,
          ...storage,
          ...stripe,
          ...queue,
        }).MAIL_HOST,
      ).toBe('smtp.example.com');
    });

    it('needs the user and the password together', () => {
      expect(() => validate({ ...base, MAIL_USER: 'mailer' })).toThrow(
        /MAIL_USER and MAIL_PASSWORD must be set together/,
      );
      expect(() => validate({ ...base, MAIL_PASSWORD: 'secret' })).toThrow(
        /MAIL_USER and MAIL_PASSWORD must be set together/,
      );
      expect(
        validate({ ...base, MAIL_USER: 'mailer', MAIL_PASSWORD: 'secret' })
          .MAIL_USER,
      ).toBe('mailer');
    });

    it('rejects a host with a protocol or a port', () => {
      for (const host of ['smtp://smtp.example.com', 'smtp.example.com:587']) {
        expect(() => validate({ ...base, MAIL_HOST: host })).toThrow(
          /MAIL_HOST must be a host name/,
        );
      }
    });

    it('rejects a sender with a line break (header injection)', () => {
      expect(() =>
        validate({ ...base, MAIL_FROM: 'a@b.co\r\nBcc: x@y.zz' }),
      ).toThrow(/MAIL_FROM must be a single line/);
    });

    it('does not print the mail password in an error', () => {
      let message = '';
      try {
        validate({
          ...base,
          MAIL_PASSWORD: 'super-secret-mail-pw',
          MAIL_PORT: '0',
        });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain('MAIL_PORT');
      expect(message).not.toContain('super-secret-mail-pw');
    });
  });

  describe('image storage settings', () => {
    it('lets development run without a bucket', () => {
      const env = validate({ ...base });
      expect(env.S3_BUCKET).toBeUndefined();
      expect(env.S3_REGION).toBe('us-east-1');
    });

    it('treats empty values in a .env file as not set', () => {
      const env = validate({
        ...base,
        S3_BUCKET: '',
        S3_REGION: '',
        S3_ENDPOINT: '',
        S3_ACCESS_KEY_ID: '',
        S3_SECRET_ACCESS_KEY: '',
        S3_PUBLIC_URL: '',
      });
      expect(env.S3_BUCKET).toBeUndefined();
      expect(env.S3_REGION).toBe('us-east-1');
      expect(env.S3_PUBLIC_URL).toBeUndefined();
    });

    it('requires S3_BUCKET in production', () => {
      const production = {
        ...base,
        ...mail,
        ...stripe,
        ...queue,
        NODE_ENV: 'production',
        CLIENT_URL: 'https://shop.example.com',
      };
      expect(() => validate(production)).toThrow(/S3_BUCKET must be set/);
      expect(validate({ ...production, ...storage }).S3_BUCKET).toBe(
        'sathrang-media',
      );
    });

    it('rejects an invalid bucket name or region', () => {
      expect(() => validate({ ...base, S3_BUCKET: 'Bad Bucket!' })).toThrow(
        /S3_BUCKET must be a valid bucket name/,
      );
      expect(() => validate({ ...base, S3_REGION: 'EU CENTRAL' })).toThrow(
        /S3_REGION must look like/,
      );
    });

    it('needs the access key and the secret together', () => {
      expect(() => validate({ ...base, S3_ACCESS_KEY_ID: 'AKIA123' })).toThrow(
        /S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together/,
      );
      expect(() =>
        validate({ ...base, S3_SECRET_ACCESS_KEY: 'secret' }),
      ).toThrow(/must be set together/);
      expect(
        validate({
          ...base,
          S3_ACCESS_KEY_ID: 'AKIA123',
          S3_SECRET_ACCESS_KEY: 'secret',
        }).S3_ACCESS_KEY_ID,
      ).toBe('AKIA123');
    });

    it('needs a full address for the endpoint and the public URL', () => {
      expect(() =>
        validate({ ...base, S3_ENDPOINT: 'localhost:9000' }),
      ).toThrow(/S3_ENDPOINT/);
      expect(() =>
        validate({ ...base, S3_PUBLIC_URL: 'cdn.example.com' }),
      ).toThrow(/S3_PUBLIC_URL/);
      const env = validate({
        ...base,
        S3_ENDPOINT: 'http://localhost:9000',
        S3_PUBLIC_URL: 'https://cdn.example.com',
      });
      expect(env.S3_PUBLIC_URL).toBe('https://cdn.example.com');
    });

    it('does not print the secret key in an error', () => {
      let message = '';
      try {
        validate({
          ...base,
          S3_SECRET_ACCESS_KEY: 'super-secret-s3-key',
          S3_REGION: '!',
        });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain('S3_REGION');
      expect(message).not.toContain('super-secret-s3-key');
    });
  });

  describe('ORDER_EXPIRY_MINUTES', () => {
    it('is 30 by default and can be changed', () => {
      expect(validate({ ...base }).ORDER_EXPIRY_MINUTES).toBe(30);
      expect(
        validate({ ...base, ORDER_EXPIRY_MINUTES: '60' }).ORDER_EXPIRY_MINUTES,
      ).toBe(60);
    });

    it('stays between 5 minutes and one day', () => {
      expect(() => validate({ ...base, ORDER_EXPIRY_MINUTES: '4' })).toThrow(
        /Invalid environment variables/,
      );
      expect(() => validate({ ...base, ORDER_EXPIRY_MINUTES: '1441' })).toThrow(
        /Invalid environment variables/,
      );
    });
  });

  describe('Stripe', () => {
    it('leaves both values out by default', () => {
      const env = validate({ ...base });
      expect(env.STRIPE_SECRET_KEY).toBeUndefined();
      expect(env.STRIPE_WEBHOOK_SECRET).toBeUndefined();
    });

    it('accepts a test key and a signing secret', () => {
      const env = validate({
        ...base,
        STRIPE_SECRET_KEY: 'sk_test_abcdefgh12345678',
        STRIPE_WEBHOOK_SECRET: 'whsec_abcdefgh12345678',
      });
      expect(env.STRIPE_SECRET_KEY).toBe('sk_test_abcdefgh12345678');
      expect(env.STRIPE_WEBHOOK_SECRET).toBe('whsec_abcdefgh12345678');
    });

    it('treats an empty value as not set', () => {
      const env = validate({
        ...base,
        STRIPE_SECRET_KEY: '',
        STRIPE_WEBHOOK_SECRET: '',
      });
      expect(env.STRIPE_SECRET_KEY).toBeUndefined();
      expect(env.STRIPE_WEBHOOK_SECRET).toBeUndefined();
    });

    it('rejects a value of the wrong shape', () => {
      expect(() => validate({ ...base, STRIPE_SECRET_KEY: 'nope' })).toThrow(
        /STRIPE_SECRET_KEY must be a Stripe secret key/,
      );
      // The publishable key is public and must never be used here.
      expect(() =>
        validate({ ...base, STRIPE_SECRET_KEY: 'pk_test_abcdefgh12345678' }),
      ).toThrow(/STRIPE_SECRET_KEY/);
      expect(() =>
        validate({
          ...base,
          STRIPE_WEBHOOK_SECRET: 'sk_test_abcdefgh12345678',
        }),
      ).toThrow(/STRIPE_WEBHOOK_SECRET must be a Stripe signing secret/);
    });

    it('requires both in production', () => {
      const production = {
        ...base,
        ...mail,
        ...storage,
        ...queue,
        NODE_ENV: 'production',
        CLIENT_URL: 'https://shop.example.com',
      };
      expect(() => validate(production)).toThrow(
        /STRIPE_SECRET_KEY must be set/,
      );
      expect(() =>
        validate({
          ...production,
          STRIPE_SECRET_KEY: stripe.STRIPE_SECRET_KEY,
        }),
      ).toThrow(/STRIPE_WEBHOOK_SECRET must be set/);
      expect(validate({ ...production, ...stripe }).STRIPE_SECRET_KEY).toBe(
        stripe.STRIPE_SECRET_KEY,
      );
    });

    it('refuses a live key outside production', () => {
      expect(() =>
        validate({ ...base, STRIPE_SECRET_KEY: 'sk_live_abcdefgh12345678' }),
      ).toThrow(/is a live key/);
      expect(() =>
        validate({
          ...base,
          NODE_ENV: 'test',
          STRIPE_SECRET_KEY: 'sk_live_abcdefgh12345678',
        }),
      ).toThrow(/is a live key/);
    });

    it('does not print the secret key in an error', () => {
      let message = '';
      try {
        validate({
          ...base,
          STRIPE_SECRET_KEY: 'sk_live_super-secret-value',
          PORT: 'abc',
        });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain('is a live key');
      expect(message).not.toContain('super-secret-value');
    });
  });
  describe('redis settings', () => {
    const production = {
      ...base,
      ...mail,
      ...storage,
      ...stripe,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://shop.example.com',
    };

    it('lets development run without Redis', () => {
      expect(validate({ ...base }).REDIS_URL).toBeUndefined();
    });

    it('treats an empty REDIS_URL as not set', () => {
      expect(validate({ ...base, REDIS_URL: '' }).REDIS_URL).toBeUndefined();
    });

    it('requires Redis in production', () => {
      expect(() => validate(production)).toThrow(
        /REDIS_URL must be set in production/,
      );
      expect(validate({ ...production, ...queue }).REDIS_URL).toBe(
        'redis://localhost:6379',
      );
    });

    it('accepts a TLS address and rejects anything else', () => {
      expect(
        validate({
          ...base,
          REDIS_URL: 'rediss://:secret@cache.example.com:6380',
        }).REDIS_URL,
      ).toContain('rediss://');
      expect(() =>
        validate({ ...base, REDIS_URL: 'http://localhost:6379' }),
      ).toThrow(/REDIS_URL must be a Redis connection string/);
    });
  });
});
