import { Controller, Get, INestApplication, Req } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { Public } from './../src/modules/auth/decorators/public.decorator';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';

// Only exists in this test, to exercise cookies and the rate limiter.
@Public()
@Controller('probe')
class ProbeController {
  @Get('cookie')
  cookie(@Req() req: Request) {
    return { token: (req.cookies as Record<string, string>)['refresh_token'] };
  }

  @Get('ping')
  ping() {
    return { pong: true };
  }
}

async function createApp(): Promise<INestApplication<App>> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  })
    .overrideProvider(PrismaService)
    .useValue({ $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) })
    .compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}

async function hit(app: INestApplication<App>, times: number, ip?: string) {
  let last = 0;
  for (let i = 0; i < times; i++) {
    const req = request(app.getHttpServer()).get('/api/v1/probe/ping');
    last = (await (ip ? req.set('X-Forwarded-For', ip) : req)).status;
  }
  return last;
}

describe('Cookies and rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  afterEach(async () => {
    await app.close();
    delete process.env.TRUST_PROXY_HOPS;
  });

  describe('cookies', () => {
    beforeEach(async () => {
      app = await createApp();
    });

    it('parses the refresh_token cookie', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/probe/cookie')
        .set('Cookie', 'refresh_token=abc123')
        .expect(200);

      expect(res.body).toEqual({ data: { token: 'abc123' } });
    });
  });

  describe('rate limiting without a proxy', () => {
    beforeEach(async () => {
      app = await createApp();
    });

    it('allows 100 requests a minute, then answers 429 in the error shape', async () => {
      expect(await hit(app, 100)).toBe(200);

      const res = await request(app.getHttpServer())
        .get('/api/v1/probe/ping')
        .expect(429);

      expect(res.body).toMatchObject({
        statusCode: 429,
        error: 'TOO_MANY_REQUESTS',
      });
      expect(res.headers['retry-after']).toBeDefined();
    });

    it('cannot be bypassed by faking X-Forwarded-For', async () => {
      await hit(app, 100, '1.1.1.1');

      expect(await hit(app, 1, '2.2.2.2')).toBe(429);
    });

    it('never limits the health check', async () => {
      await hit(app, 100);

      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    });
  });

  describe('rate limiting behind one proxy (TRUST_PROXY_HOPS=1)', () => {
    beforeEach(async () => {
      process.env.TRUST_PROXY_HOPS = '1';
      app = await createApp();
    });

    it('counts each visitor address separately', async () => {
      await hit(app, 100, '1.1.1.1');

      expect(await hit(app, 1, '1.1.1.1')).toBe(429);
      expect(await hit(app, 1, '2.2.2.2')).toBe(200);
    });
  });
});
