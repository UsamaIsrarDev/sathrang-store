import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: Record<string, unknown> & { id: string; accessToken: string };
  error?: string;
}

// Real PostgreSQL: the unique code, the CHECK constraints and the row lock.
describe('Coupons and settings admin (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;

  function call(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    role: Role = 'ADMIN',
  ) {
    return request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${tokens[role]}`);
  }

  async function createCoupon(body: object): Promise<string> {
    const res = await call('post', '/admin/coupons').send(body).expect(201);
    return (res.body as Body).data.id;
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN'] as const) {
      const email = `${role.toLowerCase()}@example.com`;
      const password = 'Sup3r-secret-pass';
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password, firstName: 'Test', lastName: 'User' })
        .expect(201);
      await prisma.user.update({ where: { email }, data: { role } });
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(200);
      tokens[role] = (res.body as Body).data.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  it('keeps coupons for staff and settings for admins', async () => {
    await call('get', '/admin/coupons', 'CUSTOMER').expect(403);
    await call('get', '/admin/coupons', 'MANAGER').expect(200);
    await call('get', '/admin/settings/tax', 'MANAGER').expect(403);
    await call('get', '/admin/settings/tax').expect(200);
  });

  it('stores the code in capitals and refuses a taken one', async () => {
    const body = { code: ' spring ', type: 'FIXED', value: 500 };
    const res = await call('post', '/admin/coupons').send(body).expect(201);
    expect((res.body as Body).data['code']).toBe('SPRING');

    await call('post', '/admin/coupons')
      .send({ ...body, code: 'SPRING' })
      .expect(409);
  });

  it('checks a change against the stored values', async () => {
    const id = await createCoupon({
      code: 'WINDOW',
      type: 'PERCENT',
      value: 10,
      expiresAt: '2027-01-01T00:00:00Z',
    });

    await call('patch', `/admin/coupons/${id}`)
      .send({ startsAt: '2027-02-01T00:00:00Z' })
      .expect(422);
    await call('patch', `/admin/coupons/${id}`)
      .send({ value: 101 })
      .expect(422);
    await call('patch', `/admin/coupons/${id}`)
      .send({ code: 'OTHER' })
      .expect(422);
    await call('patch', `/admin/coupons/${id}`)
      .send({ expiresAt: null })
      .expect(200);
  });

  it('deletes only a coupon that was never used', async () => {
    const id = await createCoupon({ code: 'ONCE', type: 'FIXED', value: 100 });
    await prisma.coupon.update({ where: { id }, data: { usedCount: 1 } });
    await call('delete', `/admin/coupons/${id}`).expect(409);

    await prisma.coupon.update({ where: { id }, data: { usedCount: 0 } });
    await call('delete', `/admin/coupons/${id}`).expect(204);
    await call('delete', `/admin/coupons/${id}`).expect(404);
  });

  it('replaces a setting and refuses a partial one', async () => {
    const shipping = { flatRateCents: 500, freeOverCents: 5000 };
    await call('put', '/admin/settings/shipping').send(shipping).expect(200);
    await call('put', '/admin/settings/shipping')
      .send({ flatRateCents: 900 })
      .expect(422);

    const res = await call('get', '/admin/settings/shipping').expect(200);
    expect((res.body as Body).data).toEqual(shipping);
  });
});
