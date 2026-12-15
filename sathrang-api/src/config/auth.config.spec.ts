import { authConfig, REFRESH_COOKIE_NAME } from './auth.config';

const SECRET = 'test-only-secret-that-is-at-least-32-chars';

describe('authConfig', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  function load(values: Record<string, string>) {
    process.env = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: SECRET,
      ...values,
    };
    return authConfig();
  }

  it('reads the validated settings', () => {
    expect(load({})).toEqual({
      accessSecret: SECRET,
      accessTtlSeconds: 900,
      refreshTtlDays: 30,
      passwordResetTtlMinutes: 60,
      refreshCookie: {
        name: REFRESH_COOKIE_NAME,
        sameSite: 'lax',
        secure: false,
      },
    });
  });

  it('makes the refresh cookie Secure in production', () => {
    const config = load({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://shop.example.com',
      MAIL_HOST: 'smtp.example.com',
      MAIL_FROM: 'Sathrang <no-reply@example.com>',
      S3_BUCKET: 'sathrang-media',
      REDIS_URL: 'redis://localhost:6379',
      STRIPE_SECRET_KEY: 'sk_live_abcdefgh12345678',
      STRIPE_WEBHOOK_SECRET: 'whsec_abcdefgh12345678',
    });
    expect(config.refreshCookie.secure).toBe(true);
  });
});
