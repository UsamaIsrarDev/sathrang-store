import { INestApplication, Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import {
  MailService,
  type PasswordResetMail,
} from './../src/modules/mail/mail.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { createFakePrisma, type FakePrisma } from './helpers/fake-prisma';

const USER = {
  email: 'anna@example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Anna',
  lastName: 'Rossi',
};
const NEW_PASSWORD = 'An0ther!Passw0rd';
const COOKIE = 'refresh_token';
const MINUTE_MS = 60_000;

function cookieValue(res: request.Response): string {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const line = header?.find((l) => l.startsWith(`${COOKIE}=`));
  if (line === undefined) {
    throw new Error('response has no refresh cookie');
  }
  return line.split(';')[0].slice(COOKIE.length + 1);
}

describe('Password reset and change (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: FakePrisma;
  let sent: PasswordResetMail[];
  let sendPasswordReset: jest.Mock<Promise<void>, [PasswordResetMail]>;

  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    prisma = createFakePrisma();
    sent = [];
    sendPasswordReset = jest.fn((mail: PasswordResetMail) => {
      sent.push(mail);
      return Promise.resolve();
    });
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(MailService)
      .useValue({ sendPasswordReset })
      .compile();

    app = moduleFixture.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  async function register() {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(USER)
      .expect(201);
    return {
      accessToken: res.body.data.accessToken as string,
      refreshToken: cookieValue(res),
    };
  }

  async function login(password = USER.password) {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email: USER.email, password });
    return res;
  }

  const forgot = (email = USER.email) =>
    http().post('/api/v1/auth/forgot-password').send({ email });

  const reset = (token: string, newPassword = NEW_PASSWORD) =>
    http().post('/api/v1/auth/reset-password').send({ token, newPassword });

  /** Asks for a reset email and returns the secret from the link in it. */
  async function requestToken(): Promise<string> {
    await forgot().expect(204);
    const link = new URL(sent[sent.length - 1].resetUrl);
    return link.searchParams.get('token') as string;
  }

  describe('POST /auth/forgot-password', () => {
    it('emails a reset link to an existing account and answers 204', async () => {
      await register();

      const res = await forgot().expect(204);

      expect(res.text).toBe('');
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        to: 'anna@example.com',
        firstName: 'Anna',
        expiresInMinutes: 60,
      });
      const link = new URL(sent[0].resetUrl);
      expect(link.origin + link.pathname).toBe(
        'http://localhost:3000/reset-password',
      );
      expect(link.searchParams.get('token')?.length).toBeGreaterThan(30);
    });

    it('stores only a hash of the token, valid for an hour', async () => {
      await register();
      const token = await requestToken();

      expect(prisma.resetTokens).toHaveLength(1);
      const [row] = prisma.resetTokens;
      expect(row.tokenHash).toBe(
        createHash('sha256').update(token).digest('hex'),
      );
      expect(JSON.stringify(row)).not.toContain(token);
      expect(row.usedAt).toBeNull();
      const lifetime = row.expiresAt.getTime() - Date.now();
      expect(lifetime).toBeGreaterThan(59 * MINUTE_MS);
      expect(lifetime).toBeLessThanOrEqual(60 * MINUTE_MS);
    });

    it('answers an unknown email the same way and sends nothing', async () => {
      await register();

      const unknown = await forgot('nobody@example.com').expect(204);

      expect(unknown.text).toBe('');
      expect(sent).toHaveLength(0);
      expect(prisma.resetTokens).toHaveLength(0);
    });

    it('sends nothing to a suspended account, and still answers 204', async () => {
      await register();
      prisma.users[0].status = 'SUSPENDED';

      await forgot().expect(204);

      expect(sent).toHaveLength(0);
      expect(prisma.resetTokens).toHaveLength(0);
    });

    it('ignores case and spaces in the email', async () => {
      await register();

      await forgot('  ANNA@Example.COM ').expect(204);

      expect(sent).toHaveLength(1);
    });

    it('rejects a malformed email with 422', async () => {
      const res = await forgot('not-an-email').expect(422);
      expect(res.body.error).toBe('VALIDATION_ERROR');
    });

    it('sends one email per minute per account', async () => {
      await register();
      const first = await requestToken();

      await forgot().expect(204);
      expect(sent).toHaveLength(1);
      expect(prisma.resetTokens).toHaveLength(1);

      // A minute later a new link is possible, and it replaces the old one.
      prisma.resetTokens[0].createdAt = new Date(Date.now() - 2 * MINUTE_MS);
      const second = await requestToken();

      expect(sent).toHaveLength(2);
      expect(second).not.toBe(first);
      await reset(first).expect(400);
      await reset(second).expect(204);
    });

    it('still answers 204 when the mail server fails, without logging the link', async () => {
      const logged = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      sendPasswordReset.mockRejectedValue(new Error('SMTP down'));
      await register();

      await forgot().expect(204);
      // The failure is handled after the response, so give it a moment.
      await new Promise((resolve) => setImmediate(resolve));

      expect(logged).toHaveBeenCalledTimes(1);
      const message = String(logged.mock.calls[0][0]);
      expect(message).toContain('SMTP down');
      expect(message).not.toContain('reset-password');
    });

    it('answers the sixth request in a minute with 429', async () => {
      for (let i = 0; i < 5; i++) {
        await forgot('nobody@example.com').expect(204);
      }

      const res = await forgot('nobody@example.com').expect(429);
      expect(res.body.error).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('POST /auth/reset-password', () => {
    it('sets the new password: the new one logs in, the old one does not', async () => {
      await register();
      const token = await requestToken();

      const res = await reset(token).expect(204);

      expect(res.text).toBe('');
      await login(NEW_PASSWORD).then((r) => expect(r.status).toBe(200));
      await login(USER.password).then((r) => expect(r.status).toBe(401));
      expect(prisma.users[0].passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('works once only', async () => {
      await register();
      const token = await requestToken();

      await reset(token).expect(204);
      const again = await reset(token, 'Yet!Another!Passw0rd').expect(400);

      expect(again.body).toMatchObject({
        statusCode: 400,
        error: 'INVALID_RESET_TOKEN',
        message: 'Invalid or expired reset token',
      });
      await login(NEW_PASSWORD).then((r) => expect(r.status).toBe(200));
    });

    it('logs the user out everywhere', async () => {
      const { refreshToken } = await register();
      const otherDevice = cookieValue(await login());
      const token = await requestToken();

      await reset(token).expect(204);

      for (const cookie of [refreshToken, otherDevice]) {
        await http()
          .post('/api/v1/auth/refresh')
          .set('Cookie', `${COOKIE}=${cookie}`)
          .expect(401);
      }
      expect(prisma.sessions.every((s) => s.revokedAt !== null)).toBe(true);
    });

    it('answers an unknown, a used and an expired token identically', async () => {
      await register();
      const used = await requestToken();
      await reset(used).expect(204);

      prisma.resetTokens[0].createdAt = new Date(Date.now() - 2 * MINUTE_MS);
      const expired = await requestToken();
      prisma.resetTokens[1].expiresAt = new Date(Date.now() - 1000);

      const bodies = [];
      for (const token of ['x'.repeat(43), used, expired]) {
        const res = await reset(token).expect(400);
        const { requestId: _ignored, ...rest } = res.body;
        bodies.push(rest);
      }

      expect(bodies[1]).toEqual(bodies[0]);
      expect(bodies[2]).toEqual(bodies[0]);
      expect(bodies[0].error).toBe('INVALID_RESET_TOKEN');
    });

    it('keeps the old password when the token is expired', async () => {
      await register();
      const token = await requestToken();
      prisma.resetTokens[0].expiresAt = new Date(Date.now() - 1000);

      await reset(token).expect(400);

      await login(USER.password).then((r) => expect(r.status).toBe(200));
    });

    it('lets only one of two simultaneous requests win', async () => {
      await register();
      const token = await requestToken();

      const results = await Promise.all([
        reset(token, 'First!Passw0rd-new'),
        reset(token, 'Second!Passw0rd-new'),
      ]);

      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        204, 400,
      ]);
    });

    it('rejects a short password with 422 and keeps the token usable', async () => {
      await register();
      const token = await requestToken();

      const res = await reset(token, 'short').expect(422);

      expect(res.body.details).toEqual([
        { field: 'newPassword', message: expect.any(String) },
      ]);
      await reset(token).expect(204);
    });

    it('rejects unknown fields and a missing token with 422', async () => {
      await http()
        .post('/api/v1/auth/reset-password')
        .send({ token: 'abc', newPassword: NEW_PASSWORD, email: 'a@b.co' })
        .expect(422);
      await http()
        .post('/api/v1/auth/reset-password')
        .send({ newPassword: NEW_PASSWORD })
        .expect(422);
    });

    it('answers the sixth attempt in a minute with 429', async () => {
      for (let i = 0; i < 5; i++) {
        await reset('guess').expect(400);
      }

      await reset('guess').expect(429);
    });
  });

  describe('POST /auth/change-password', () => {
    const change = (
      accessToken: string,
      body: Record<string, unknown>,
      cookie?: string,
    ) => {
      const req = http()
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`);
      return (cookie ? req.set('Cookie', `${COOKIE}=${cookie}`) : req).send(
        body,
      );
    };

    it('needs a logged-in user', async () => {
      await http()
        .post('/api/v1/auth/change-password')
        .send({ currentPassword: USER.password, newPassword: NEW_PASSWORD })
        .expect(401);
    });

    it('changes the password and keeps this device logged in', async () => {
      const { accessToken, refreshToken } = await register();

      const res = await change(
        accessToken,
        { currentPassword: USER.password, newPassword: NEW_PASSWORD },
        refreshToken,
      ).expect(204);

      expect(res.text).toBe('');
      await login(NEW_PASSWORD).then((r) => expect(r.status).toBe(200));
      await login(USER.password).then((r) => expect(r.status).toBe(401));

      // This device got a fresh cookie that works.
      const fresh = cookieValue(res);
      expect(fresh).not.toBe(refreshToken);
      await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', `${COOKIE}=${fresh}`)
        .expect(200);
    });

    it('logs out every other device', async () => {
      const { accessToken, refreshToken } = await register();
      const otherDevice = cookieValue(await login());

      await change(accessToken, {
        currentPassword: USER.password,
        newPassword: NEW_PASSWORD,
      }).expect(204);

      for (const cookie of [refreshToken, otherDevice]) {
        await http()
          .post('/api/v1/auth/refresh')
          .set('Cookie', `${COOKIE}=${cookie}`)
          .expect(401);
      }
    });

    it('answers a wrong current password with a field error, not 401', async () => {
      const { accessToken, refreshToken } = await register();

      const res = await change(accessToken, {
        currentPassword: 'Wrong!Passw0rd',
        newPassword: NEW_PASSWORD,
      }).expect(422);

      expect(res.body).toMatchObject({
        statusCode: 422,
        error: 'VALIDATION_ERROR',
        details: [
          {
            field: 'currentPassword',
            message: 'Current password is incorrect',
          },
        ],
      });
      // Nothing changed.
      await login(USER.password).then((r) => expect(r.status).toBe(200));
      await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', `${COOKIE}=${refreshToken}`)
        .expect(200);
    });

    it('rejects a new password equal to the current one', async () => {
      const { accessToken } = await register();

      const res = await change(accessToken, {
        currentPassword: USER.password,
        newPassword: USER.password,
      }).expect(422);

      expect(res.body.details[0].field).toBe('newPassword');
    });

    it('rejects a short new password and unknown fields with 422', async () => {
      const { accessToken } = await register();

      await change(accessToken, {
        currentPassword: USER.password,
        newPassword: 'short',
      }).expect(422);
      await change(accessToken, {
        currentPassword: USER.password,
        newPassword: NEW_PASSWORD,
        role: 'ADMIN',
      }).expect(422);
    });

    it('answers the sixth attempt in a minute with 429', async () => {
      const { accessToken } = await register();
      const body = {
        currentPassword: 'Wrong!Passw0rd',
        newPassword: NEW_PASSWORD,
      };
      for (let i = 0; i < 5; i++) {
        await change(accessToken, body).expect(422);
      }

      await change(accessToken, body).expect(429);
    });
  });
});
