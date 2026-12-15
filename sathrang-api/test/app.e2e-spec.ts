import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  // Stands in for PostgreSQL, so these tests pass with or without Docker.
  const queryRaw = jest.fn();

  beforeEach(async () => {
    queryRaw.mockReset().mockResolvedValue([{ '?column?': 1 }]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: queryRaw })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  it('/api/v1 (GET) returns API info under the global prefix', () => {
    return request(app.getHttpServer())
      .get('/api/v1')
      .expect(200)
      .expect({ name: 'Sathrang API', version: 'v1', environment: 'test' });
  });

  it('/api/v1/health (GET) reports ok with the database up', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('up');
    // The tests set no REDIS_URL, so nothing uses Redis.
    expect(res.body.redis).toBe('disabled');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('/api/v1/health (GET) answers 503 when the database is down', async () => {
    queryRaw.mockRejectedValue(new Error('ECONNREFUSED'));

    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);

    expect(res.body.status).toBe('error');
    expect(res.body.db).toBe('down');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('/ (GET) is not served without the prefix', () => {
    return request(app.getHttpServer()).get('/').expect(404);
  });

  afterEach(async () => {
    await app.close();
  });
});
