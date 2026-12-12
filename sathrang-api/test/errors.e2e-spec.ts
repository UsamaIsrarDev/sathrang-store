import {
  ConflictException,
  Controller,
  Get,
  INestApplication,
  Logger,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { Public } from './../src/modules/auth/decorators/public.decorator';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';

// Only exists in this test, to exercise the global filter and interceptor.
@Public()
@Controller('probe')
class ProbeController {
  @Get('ok')
  ok() {
    return { id: '1' };
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('Product not found');
  }

  @Post('sold-out')
  soldOut() {
    throw new ConflictException({
      error: 'OUT_OF_STOCK',
      message: 'Only 1 left',
    });
  }

  @Get('crash')
  crash(): never {
    throw new Error('connect ECONNREFUSED secret-host:5432');
  }
}

describe('Error format and response envelope (e2e)', () => {
  let app: INestApplication<App>;
  const queryRaw = jest.fn();

  beforeEach(async () => {
    queryRaw.mockReset().mockResolvedValue([{ '?column?': 1 }]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: queryRaw })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('wraps a successful response as { data }', () => {
    return request(app.getHttpServer())
      .get('/api/v1/probe/ok')
      .expect(200)
      .expect({ data: { id: '1' } });
  });

  it('keeps the info and health bodies unwrapped', async () => {
    const info = await request(app.getHttpServer()).get('/api/v1').expect(200);
    const health = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(info.body.name).toBe('Sathrang API');
    expect(health.body.status).toBe('ok');
  });

  it('keeps the unwrapped health body when the database is down', async () => {
    queryRaw.mockRejectedValue(new Error('ECONNREFUSED'));

    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);

    expect(res.body).toMatchObject({ status: 'error', db: 'down' });
    expect(res.body.requestId).toBeUndefined();
  });

  it('answers errors in the standard shape with a request id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/missing')
      .expect(404);

    expect(res.body).toEqual({
      statusCode: 404,
      error: 'NOT_FOUND',
      message: 'Product not found',
      requestId: res.headers['x-request-id'],
    });
  });

  it('returns the same shape for an unknown route', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/nope')
      .expect(404);

    expect(res.body.error).toBe('NOT_FOUND');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('supports business error codes', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/probe/sold-out')
      .expect(409);

    expect(res.body).toMatchObject({
      statusCode: 409,
      error: 'OUT_OF_STOCK',
      message: 'Only 1 left',
    });
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/probe/sold-out')
      .set('Content-Type', 'application/json')
      .send('{"name": ')
      .expect(400);

    expect(res.body).toMatchObject({
      statusCode: 400,
      error: 'BAD_REQUEST',
    });
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('returns 413 for a body that is too large', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/probe/sold-out')
      .send({ filler: 'x'.repeat(200_000) })
      .expect(413);

    expect(res.body).toMatchObject({
      statusCode: 413,
      error: 'PAYLOAD_TOO_LARGE',
    });
  });

  it('never leaks the details of an unexpected error', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/crash')
      .expect(500);

    expect(res.body).toMatchObject({
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
  });

  it('echoes a safe X-Request-Id and exposes it to browsers', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/missing')
      .set('Origin', 'http://localhost:3000')
      .set('X-Request-Id', 'trace-42')
      .expect(404);

    expect(res.headers['x-request-id']).toBe('trace-42');
    expect(res.body.requestId).toBe('trace-42');
    expect(res.headers['access-control-expose-headers']).toContain(
      'X-Request-Id',
    );
  });
});
