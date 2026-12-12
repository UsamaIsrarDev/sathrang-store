import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';
import { createFakePrisma, type FakePrisma } from './helpers/fake-prisma';

// Only exists in this test, to show that a new access token really works.
@Controller('probe')
class ProbeController {
  @Get('me')
  me() {
    return { ok: true };
  }
}

const REGISTER = {
  email: 'anna@example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Anna',
  lastName: 'Rossi',
};
const COOKIE = 'refresh_token';

/** The raw `Set-Cookie` line for the refresh cookie, if the response has one. */
function setCookie(res: request.Response): string | undefined {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  return header?.find((line) => line.startsWith(`${COOKIE}=`));
}

/** The cookie's value. An empty string means the server cleared it. */
function cookieValue(res: request.Response): string {
  const line = setCookie(res);
  if (line === undefined) {
    throw new Error('response has no refresh cookie');
  }
  return line.split(';')[0].slice(COOKIE.length + 1);
}

describe('Refresh tokens and logout (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: FakePrisma;

  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    prisma = createFakePrisma();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  async function register(email = REGISTER.email) {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ ...REGISTER, email })
      .expect(201);
    return {
      accessToken: res.body.data.accessToken as string,
      refreshToken: cookieValue(res),
    };
  }

  async function login(email = REGISTER.email) {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: REGISTER.password })
      .expect(200);
    return {
      accessToken: res.body.data.accessToken as string,
      refreshToken: cookieValue(res),
    };
  }

  const refresh = (token?: string) => {
    const req = http().post('/api/v1/auth/refresh');
    return token === undefined ? req : req.set('Cookie', `${COOKIE}=${token}`);
  };

  describe('the refresh cookie', () => {
    it('is set by register and login, only on the auth routes', async () => {
      const registered = await http()
        .post('/api/v1/auth/register')
        .send(REGISTER)
        .expect(201);
      const loggedIn = await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email, password: REGISTER.password })
        .expect(200);

      for (const res of [registered, loggedIn]) {
        const line = setCookie(res) ?? '';
        expect(line).toMatch(/; HttpOnly/);
        expect(line).toMatch(/; Path=\/api\/v1\/auth(;|$)/);
        expect(line).toMatch(/; SameSite=Lax/);
        expect(line).toMatch(/; Expires=/);
        // Not Secure in the test environment (it is in production).
        expect(line).not.toMatch(/; Secure/);
        expect(cookieValue(res).length).toBeGreaterThan(30);
      }
    });

    it('keeps the refresh token out of the response body', async () => {
      const res = await http()
        .post('/api/v1/auth/login')
        .send({ email: 'x@example.com', password: 'whatever-it-is' });
      expect(JSON.stringify(res.body)).not.toContain('refresh');

      await register();
      const ok = await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email, password: REGISTER.password })
        .expect(200);
      expect(JSON.stringify(ok.body)).not.toContain(cookieValue(ok));
      expect(Object.keys(ok.body.data).sort()).toEqual(['accessToken', 'user']);
    });

    it('stores only a hash, with the device details', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .set('User-Agent', 'JestBrowser/1.0')
        .send(REGISTER)
        .expect(201);
      const token = cookieValue(res);

      expect(prisma.sessions).toHaveLength(1);
      const [stored] = prisma.sessions;
      expect(stored.refreshTokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(stored.refreshTokenHash).not.toContain(token);
      expect(stored.userAgent).toBe('JestBrowser/1.0');
      expect(stored.ip).toEqual(expect.any(String));
      expect(stored.expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 29 * 24 * 60 * 60 * 1000,
      );
    });

    it('starts a separate family for each login', async () => {
      await register();
      await login();

      const families = new Set(prisma.sessions.map((s) => s.familyId));
      expect(families.size).toBe(2);
    });
  });

  describe('POST /auth/refresh', () => {
    it('returns a new access token and rotates the cookie', async () => {
      const { refreshToken } = await register();

      const res = await refresh(refreshToken).expect(200);

      expect(res.body.data).toEqual({ accessToken: expect.any(String) });
      const next = cookieValue(res);
      expect(next).not.toBe(refreshToken);
      expect(next.length).toBeGreaterThan(30);
      expect(setCookie(res)).toMatch(/; HttpOnly/);

      // Old row retired, new row in the same family.
      expect(prisma.sessions).toHaveLength(2);
      expect(prisma.sessions[0].revokedAt).toBeInstanceOf(Date);
      expect(prisma.sessions[1].revokedAt).toBeNull();
      expect(prisma.sessions[1].familyId).toBe(prisma.sessions[0].familyId);
    });

    it('can be repeated with each new cookie', async () => {
      let token = (await register()).refreshToken;
      for (let i = 0; i < 3; i++) {
        const res = await refresh(token).expect(200);
        token = cookieValue(res);
      }
      expect(prisma.sessions.filter((s) => !s.revokedAt)).toHaveLength(1);
    });

    it('gives an access token that works on protected routes', async () => {
      const { refreshToken } = await register();
      const res = await refresh(refreshToken).expect(200);

      await http()
        .get('/api/v1/probe/me')
        .set('Authorization', `Bearer ${res.body.data.accessToken}`)
        .expect(200);
    });

    it('answers 401 without a cookie', async () => {
      const res = await refresh().expect(401);
      expect(res.body).toMatchObject({
        statusCode: 401,
        error: 'UNAUTHORIZED',
        requestId: expect.any(String),
      });
    });

    it('answers 401 for an unknown token and clears the cookie', async () => {
      const res = await refresh('not-a-real-token').expect(401);
      expect(cookieValue(res)).toBe('');
    });

    it('answers 401 for an expired session', async () => {
      const { refreshToken } = await register();
      prisma.sessions[0].expiresAt = new Date(Date.now() - 1000);

      await refresh(refreshToken).expect(401);
    });

    it('answers 401 for a suspended user and revokes the family', async () => {
      const { refreshToken } = await register();
      prisma.users[0].status = 'SUSPENDED';

      await refresh(refreshToken).expect(401);
      expect(prisma.sessions.every((s) => s.revokedAt)).toBe(true);
    });

    describe('reuse of an old token', () => {
      it('revokes the whole family, the new token included', async () => {
        const first = (await register()).refreshToken;
        const second = cookieValue(await refresh(first).expect(200));
        const third = cookieValue(await refresh(second).expect(200));

        // Someone replays the very first token.
        const replay = await refresh(first).expect(401);
        expect(cookieValue(replay)).toBe('');

        // The legitimate holder of the newest token is out as well.
        await refresh(third).expect(401);
        expect(prisma.sessions.every((s) => s.revokedAt)).toBe(true);
      });

      it('leaves other logins of the same user alone', async () => {
        const phone = (await register()).refreshToken;
        const laptop = (await login()).refreshToken;

        const next = cookieValue(await refresh(phone).expect(200));
        await refresh(phone).expect(401); // replay on the phone family

        await refresh(next).expect(401);
        await refresh(laptop).expect(200);
      });

      it('lets only one of two simultaneous refreshes win', async () => {
        const { refreshToken } = await register();

        const results = await Promise.all([
          refresh(refreshToken),
          refresh(refreshToken),
        ]);

        expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
          200, 401,
        ]);
        // The loser is treated as a replay, so the family ends up revoked.
        expect(prisma.sessions.every((s) => s.revokedAt)).toBe(true);
      });
    });
  });

  describe('POST /auth/logout', () => {
    it('needs an access token', async () => {
      const { refreshToken } = await register();

      await http()
        .post('/api/v1/auth/logout')
        .set('Cookie', `${COOKIE}=${refreshToken}`)
        .expect(401);
      expect(prisma.sessions[0].revokedAt).toBeNull();
    });

    it('revokes the session of the cookie and clears it (204)', async () => {
      const { accessToken, refreshToken } = await register();

      const res = await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Cookie', `${COOKIE}=${refreshToken}`)
        .expect(204);

      expect(res.text).toBe('');
      expect(cookieValue(res)).toBe('');
      await refresh(refreshToken).expect(401);
    });

    it('answers 204 and clears the cookie even without one', async () => {
      const { accessToken } = await register();

      const res = await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);

      expect(cookieValue(res)).toBe('');
    });

    it('only ends this device, not the user’s other logins', async () => {
      const phone = await register();
      const laptop = await login();

      await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${phone.accessToken}`)
        .set('Cookie', `${COOKIE}=${phone.refreshToken}`)
        .expect(204);

      await refresh(phone.refreshToken).expect(401);
      await refresh(laptop.refreshToken).expect(200);
    });

    it('cannot revoke another user’s session with a stolen cookie value', async () => {
      const anna = await register();
      const bob = await register('bob@example.com');

      await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${anna.accessToken}`)
        .set('Cookie', `${COOKIE}=${bob.refreshToken}`)
        .expect(204);

      await refresh(bob.refreshToken).expect(200);
    });
  });

  describe('POST /auth/logout-all', () => {
    it('needs an access token', async () => {
      await http().post('/api/v1/auth/logout-all').expect(401);
    });

    it('revokes every session of the user and no one else’s', async () => {
      const phone = await register();
      const laptop = await login();
      const bob = await register('bob@example.com');

      const res = await http()
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${phone.accessToken}`)
        .expect(204);

      expect(cookieValue(res)).toBe('');
      await refresh(phone.refreshToken).expect(401);
      await refresh(laptop.refreshToken).expect(401);
      await refresh(bob.refreshToken).expect(200);
    });
  });
});
