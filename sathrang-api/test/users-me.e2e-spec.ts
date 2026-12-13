import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';
import { createFakePrisma, type FakePrisma } from './helpers/fake-prisma';

const ANNA = {
  email: 'anna@example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Anna',
  lastName: 'Rossi',
};
const MARCO = { ...ANNA, email: 'marco@example.com', firstName: 'Marco' };

describe('Profile: /me (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: FakePrisma;

  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    prisma = createFakePrisma();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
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

  async function register(
    user: typeof ANNA | (typeof ANNA & { phone: string }) = ANNA,
  ) {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    return res.body.data.accessToken as string;
  }

  const get = (token: string) =>
    http().get('/api/v1/me').set('Authorization', `Bearer ${token}`);
  const patch = (token: string, body: Record<string, unknown>) =>
    http()
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  describe('GET /me', () => {
    it('needs an access token', async () => {
      await http().get('/api/v1/me').expect(401);
    });

    it('returns the profile, never the password hash', async () => {
      const token = await register();

      const res = await get(token).expect(200);

      expect(res.body.data).toEqual({
        id: expect.any(String),
        email: 'anna@example.com',
        firstName: 'Anna',
        lastName: 'Rossi',
        phone: null,
        country: null,
        role: 'CUSTOMER',
        emailVerified: false,
        createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
    });

    it('returns the phone and country given at registration', async () => {
      const token = await register({
        ...ANNA,
        phone: '+39 333 1234567',
        country: 'it',
      } as typeof ANNA & { phone: string });

      const res = await get(token).expect(200);

      expect(res.body.data).toMatchObject({
        phone: '+39 333 1234567',
        country: 'IT',
      });
    });

    it('shows emailVerified once the email is verified', async () => {
      const token = await register();
      prisma.users[0].emailVerifiedAt = new Date();

      const res = await get(token).expect(200);

      expect(res.body.data.emailVerified).toBe(true);
    });

    it('refuses a suspended user even with a valid token', async () => {
      const token = await register();
      prisma.users[0].status = 'SUSPENDED';

      await get(token).expect(401);
    });
  });

  describe('PATCH /me', () => {
    it('needs an access token', async () => {
      await http().patch('/api/v1/me').send({ firstName: 'X' }).expect(401);
    });

    it('changes only the fields that are sent', async () => {
      const token = await register();

      const res = await patch(token, { firstName: '  Giulia ' }).expect(200);

      expect(res.body.data).toMatchObject({
        firstName: 'Giulia',
        lastName: 'Rossi',
        phone: null,
      });
      const again = await get(token).expect(200);
      expect(again.body.data.firstName).toBe('Giulia');
    });

    it('sets the phone and the country, storing the country in capitals', async () => {
      const token = await register();

      const res = await patch(token, {
        phone: ' +39 333 1234567 ',
        country: 'it',
        lastName: 'Bianchi',
      }).expect(200);

      expect(res.body.data).toMatchObject({
        lastName: 'Bianchi',
        phone: '+39 333 1234567',
        country: 'IT',
      });
    });

    it('clears the phone and the country with null', async () => {
      const token = await register();
      await patch(token, { phone: '+39 333 1234567', country: 'IT' }).expect(
        200,
      );

      const res = await patch(token, { phone: null, country: null }).expect(
        200,
      );

      expect(res.body.data).toMatchObject({ phone: null, country: null });
    });

    it('does not accept null or an empty string as a name', async () => {
      const token = await register();

      for (const body of [
        { firstName: null },
        { lastName: null },
        { firstName: '' },
        { lastName: '   ' },
      ]) {
        const res = await patch(token, body).expect(422);
        expect(res.body.error).toBe('VALIDATION_ERROR');
      }
      const res = await get(token).expect(200);
      expect(res.body.data).toMatchObject({
        firstName: 'Anna',
        lastName: 'Rossi',
      });
    });

    it('rejects a bad phone and a bad country on their fields', async () => {
      const token = await register();

      const phone = await patch(token, { phone: 'call me' }).expect(422);
      expect(phone.body.details).toEqual([
        { field: 'phone', message: expect.stringContaining('phone') },
      ]);
      const country = await patch(token, { country: 'Italy' }).expect(422);
      expect(country.body.details[0].field).toBe('country');
      await patch(token, { phone: '' }).expect(422);
    });

    it('rejects an empty body', async () => {
      const token = await register();

      const res = await patch(token, {}).expect(422);

      expect(res.body.details).toEqual([
        { field: 'body', message: 'Send at least one field to update' },
      ]);
    });

    it('rejects fields a customer must not edit, and changes nothing', async () => {
      const token = await register();

      for (const body of [
        { role: 'ADMIN' },
        { status: 'ACTIVE' },
        { email: 'other@example.com' },
        { passwordHash: 'x' },
        { emailVerifiedAt: '2026-01-01T00:00:00.000Z' },
        { firstName: 'Giulia', role: 'ADMIN' },
      ]) {
        await patch(token, body).expect(422);
      }

      expect(prisma.users[0]).toMatchObject({
        role: 'CUSTOMER',
        email: 'anna@example.com',
        firstName: 'Anna',
      });
    });

    it('changes only the logged-in user', async () => {
      const annaToken = await register(ANNA);
      await register(MARCO);

      await patch(annaToken, { firstName: 'Giulia' }).expect(200);

      expect(prisma.users.map((u) => u.firstName)).toEqual(['Giulia', 'Marco']);
    });
  });
});
