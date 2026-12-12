import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import type { AuthUser } from './../src/modules/auth/auth.types';
import { CurrentUser } from './../src/modules/auth/decorators/current-user.decorator';
import { Public } from './../src/modules/auth/decorators/public.decorator';
import { Roles } from './../src/modules/auth/decorators/roles.decorator';
import { PrismaService } from './../src/prisma/prisma.service';
import { createFakePrisma, type FakePrisma } from './helpers/fake-prisma';

// Only exists in this test, to exercise the global guards.
@Controller('probe')
class ProbeController {
  @Public()
  @Get('open')
  open() {
    return { open: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Roles('MANAGER', 'ADMIN')
  @Get('staff')
  staff() {
    return { staff: true };
  }

  @Roles('ADMIN')
  @Get('admin')
  admin() {
    return { admin: true };
  }
}

const REGISTER = {
  email: 'anna@example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Anna',
  lastName: 'Rossi',
  phone: '+39 333 1234567',
  country: 'IT',
};

describe('Register, login and guards (e2e)', () => {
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

  async function registerAndGetToken(): Promise<string> {
    const res = await http().post('/api/v1/auth/register').send(REGISTER);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  describe('POST /auth/register', () => {
    it('creates a customer and returns the user with an access token', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send(REGISTER)
        .expect(201);

      expect(res.body.data.user).toEqual({
        id: expect.any(String),
        email: 'anna@example.com',
        firstName: 'Anna',
        lastName: 'Rossi',
        role: 'CUSTOMER',
      });
      expect(res.body.data.accessToken.split('.')).toHaveLength(3);
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    });

    it('stores an argon2id hash, never the password', async () => {
      await http().post('/api/v1/auth/register').send(REGISTER).expect(201);

      const [stored] = prisma.users;
      expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
      expect(stored.passwordHash).not.toContain(REGISTER.password);
    });

    it('lowercases the email and uppercases the country', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, email: '  Anna@Example.COM ', country: 'it' })
        .expect(201);

      expect(res.body.data.user.email).toBe('anna@example.com');
      expect(prisma.users[0].country).toBe('IT');
    });

    it('accepts a body with only the required fields', async () => {
      await http()
        .post('/api/v1/auth/register')
        .send({
          email: 'bob@example.com',
          password: REGISTER.password,
          firstName: 'Bob',
          lastName: 'Verdi',
        })
        .expect(201);
    });

    it('rejects a second account with the same email (409), ignoring case', async () => {
      await http().post('/api/v1/auth/register').send(REGISTER).expect(201);

      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, email: 'ANNA@example.com' })
        .expect(409);

      expect(res.body).toMatchObject({
        statusCode: 409,
        error: 'CONFLICT',
        requestId: expect.any(String),
      });
    });

    it('does not let a client choose its role or status', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, role: 'ADMIN' })
        .expect(422);

      expect(res.body.error).toBe('VALIDATION_ERROR');
      expect(res.body.details).toEqual([
        { field: 'role', message: 'property role should not exist' },
      ]);
      expect(prisma.users).toHaveLength(0);
    });

    it.each([
      ['a short password', { password: 'short' }, 'password'],
      ['a very long password', { password: 'x'.repeat(129) }, 'password'],
      ['a bad email', { email: 'not-an-email' }, 'email'],
      ['an empty first name', { firstName: '   ' }, 'firstName'],
      ['a bad phone', { phone: 'call me' }, 'phone'],
      ['a bad country', { country: 'ITA' }, 'country'],
    ])('returns 422 for %s', async (_name, change, field) => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, ...change })
        .expect(422);

      expect(res.body.details.map((d: { field: string }) => d.field)).toContain(
        field,
      );
    });

    it('never echoes the password in a validation error', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, password: 'tooshort' })
        .expect(422);

      expect(JSON.stringify(res.body)).not.toContain('tooshort');
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await http().post('/api/v1/auth/register').send(REGISTER).expect(201);
    });

    it('returns 200 with the user and an access token', async () => {
      const res = await http()
        .post('/api/v1/auth/login')
        .send({ email: 'Anna@example.com', password: REGISTER.password })
        .expect(200);

      expect(res.body.data.user.email).toBe('anna@example.com');
      expect(res.body.data.accessToken).toEqual(expect.any(String));
    });

    it('answers a wrong password and an unknown email the same way', async () => {
      const wrongPassword = await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email, password: 'Wrong!Passw0rd' })
        .expect(401);
      const unknownEmail = await http()
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'Wrong!Passw0rd' })
        .expect(401);

      expect(wrongPassword.body).toMatchObject({
        statusCode: 401,
        error: 'UNAUTHORIZED',
        message: 'Invalid email or password',
      });
      expect(unknownEmail.body.message).toBe(wrongPassword.body.message);
      expect(unknownEmail.body.error).toBe(wrongPassword.body.error);
    });

    it('refuses a suspended user, but only after the right password', async () => {
      prisma.users[0].status = 'SUSPENDED';

      await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email, password: REGISTER.password })
        .expect(403);
      // A wrong password still looks like any other wrong password.
      await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email, password: 'Wrong!Passw0rd' })
        .expect(401);
    });

    it('returns 422 when the password is missing', async () => {
      await http()
        .post('/api/v1/auth/login')
        .send({ email: REGISTER.email })
        .expect(422);
    });
  });

  describe('rate limit on register and login', () => {
    it('answers the sixth login in a minute with 429', async () => {
      const body = { email: 'nobody@example.com', password: 'Wrong!Passw0rd' };
      for (let i = 0; i < 5; i++) {
        await http().post('/api/v1/auth/login').send(body).expect(401);
      }

      const res = await http()
        .post('/api/v1/auth/login')
        .send(body)
        .expect(429);
      expect(res.body.error).toBe('TOO_MANY_REQUESTS');
      expect(res.headers['retry-after']).toBeDefined();
    });

    it('answers the sixth register in a minute with 429', async () => {
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/api/v1/auth/register')
          .send({ ...REGISTER, email: `user${i}@example.com` })
          .expect(201);
      }

      await http()
        .post('/api/v1/auth/register')
        .send({ ...REGISTER, email: 'user6@example.com' })
        .expect(429);
    });
  });

  describe('global guard', () => {
    it('keeps public routes open without a token', async () => {
      await http().get('/api/v1/probe/open').expect(200);
      await http().get('/api/v1/health').expect(200);
      await http().get('/api/v1').expect(200);
    });

    it('answers a protected route without a token with 401', async () => {
      const res = await http().get('/api/v1/probe/me').expect(401);
      expect(res.body).toMatchObject({
        statusCode: 401,
        error: 'UNAUTHORIZED',
        requestId: expect.any(String),
      });
    });

    it('lets a valid token through and exposes the user', async () => {
      const token = await registerAndGetToken();

      const res = await http()
        .get('/api/v1/probe/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data).toEqual({
        id: prisma.users[0].id,
        email: 'anna@example.com',
        role: 'CUSTOMER',
      });
    });

    it.each([
      ['a malformed token', 'Bearer not.a.token'],
      ['the wrong scheme', 'Basic abc'],
      [
        'a token with a bad signature',
        'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.bad',
      ],
    ])('rejects %s with 401', async (_name, header) => {
      await http()
        .get('/api/v1/probe/me')
        .set('Authorization', header)
        .expect(401);
    });

    it('rejects an unsigned token (alg none)', async () => {
      const token = await registerAndGetToken();
      const forged = [
        Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url'),
        token.split('.')[1],
        '',
      ].join('.');

      await http()
        .get('/api/v1/probe/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('stops accepting the token when the user is suspended', async () => {
      const token = await registerAndGetToken();
      prisma.users[0].status = 'SUSPENDED';

      await http()
        .get('/api/v1/probe/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });

    it('stops accepting the token when the user is deleted', async () => {
      const token = await registerAndGetToken();
      prisma.users.length = 0;

      await http()
        .get('/api/v1/probe/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('roles', () => {
    it('answers a customer on a staff or admin route with 403', async () => {
      const token = await registerAndGetToken();

      for (const path of ['staff', 'admin']) {
        const res = await http()
          .get(`/api/v1/probe/${path}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
        expect(res.body.error).toBe('FORBIDDEN');
      }
    });

    it('lets a manager reach staff routes but not admin routes', async () => {
      const token = await registerAndGetToken();
      prisma.users[0].role = 'MANAGER';

      await http()
        .get('/api/v1/probe/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      await http()
        .get('/api/v1/probe/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('lets an admin reach both, and a role change applies at once', async () => {
      const token = await registerAndGetToken();
      await http()
        .get('/api/v1/probe/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      prisma.users[0].role = 'ADMIN';

      await http()
        .get('/api/v1/probe/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });
});
