import { Body, Controller, Post } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { Public } from './../src/modules/auth/decorators/public.decorator';
import { configureApp } from './../src/app.setup';

class CreateItemDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(1)
  quantity: number;
}

// Only exists in this test, to exercise the global ValidationPipe.
@Public()
@Controller('items')
class ItemsTestController {
  @Post()
  create(@Body() dto: CreateItemDto) {
    return dto;
  }
}

describe('App setup (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ItemsTestController],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('CORS', () => {
    it('allows the configured client origin with credentials', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1')
        .set('Origin', 'http://localhost:3000')
        .expect(200);

      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:3000',
      );
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('never echoes another origin back', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1')
        .set('Origin', 'http://evil.example');

      expect(res.headers['access-control-allow-origin']).not.toBe(
        'http://evil.example',
      );
    });

    it('answers a preflight request', async () => {
      const res = await request(app.getHttpServer())
        .options('/api/v1/items')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'POST')
        .expect(204);

      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:3000',
      );
    });
  });

  describe('ValidationPipe', () => {
    it('accepts a valid body', () => {
      return request(app.getHttpServer())
        .post('/api/v1/items')
        .send({ name: 'Sage', quantity: 2 })
        .expect(201)
        .expect({ data: { name: 'Sage', quantity: 2 } });
    });

    it('returns 422 when a field is missing or empty', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/items')
        .send({ name: '', quantity: 2 })
        .expect(422);

      expect(res.body.error).toBe('VALIDATION_ERROR');
      expect(res.body.details).toContainEqual({
        field: 'name',
        message: 'name should not be empty',
      });
    });

    it('returns 422 when a field has the wrong type', () => {
      return request(app.getHttpServer())
        .post('/api/v1/items')
        .send({ name: 'Sage', quantity: 'many' })
        .expect(422);
    });

    it('returns 422 for fields that are not in the DTO', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/items')
        .send({ name: 'Sage', quantity: 2, role: 'ADMIN' })
        .expect(422);

      expect(res.body.details).toContainEqual({
        field: 'role',
        message: 'property role should not exist',
      });
    });
  });
});
