import { mailConfig } from './mail.config';

describe('mailConfig', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  function load(values: Record<string, string> = {}) {
    process.env = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: 'test-only-secret-that-is-at-least-32-chars',
      ...values,
    };
    return mailConfig();
  }

  it('has no host by default, so nothing is sent', () => {
    expect(load()).toEqual({
      host: undefined,
      port: 587,
      secure: false,
      user: undefined,
      password: undefined,
      from: 'Sathrang <no-reply@sathrang.local>',
    });
  });

  it('reads the SMTP settings', () => {
    expect(
      load({
        MAIL_HOST: 'smtp.example.com',
        MAIL_PORT: '2525',
        MAIL_USER: 'mailer',
        MAIL_PASSWORD: 'secret',
        MAIL_FROM: 'Shop <hello@example.com>',
      }),
    ).toEqual({
      host: 'smtp.example.com',
      port: 2525,
      secure: false,
      user: 'mailer',
      password: 'secret',
      from: 'Shop <hello@example.com>',
    });
  });

  it('uses TLS from the start on port 465 only', () => {
    expect(
      load({ MAIL_HOST: 'smtp.example.com', MAIL_PORT: '465' }).secure,
    ).toBe(true);
    expect(
      load({ MAIL_HOST: 'smtp.example.com', MAIL_PORT: '587' }).secure,
    ).toBe(false);
  });
});
