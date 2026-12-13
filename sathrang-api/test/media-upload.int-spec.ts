import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type { PrismaClient, Role } from '../src/generated/prisma/client';
import { MAX_IMAGE_BYTES } from '../src/modules/media/image-rules';
import { ObjectStorage } from '../src/modules/media/object-storage';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryStorage } from './helpers/in-memory-storage';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

interface Body {
  data: { url: string };
  error?: string;
  details?: { field: string; message: string }[];
}

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x24, 0, 0, 0]),
  Buffer.from('WEBPVP8 '),
]);

// Real PostgreSQL only for the staff logins; the storage is a fake in memory.
describe('POST /admin/media (real PostgreSQL)', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let app: INestApplication<App>;
  let storage: InMemoryStorage;
  const tokens = {} as Record<Role, string>;

  function upload(
    role: Role | null,
    file?: { content: Buffer; name?: string; type?: string; field?: string },
  ) {
    const req = request(app.getHttpServer()).post('/api/v1/admin/media');
    if (role) req.set('Authorization', `Bearer ${tokens[role]}`);
    if (file) {
      req.attach(file.field ?? 'file', file.content, {
        filename: file.name ?? 'photo.png',
        contentType: file.type ?? 'image/png',
      });
    }
    return req;
  }

  function body(res: { body: unknown }): Body {
    return res.body as Body;
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    storage = new InMemoryStorage();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();

    for (const role of ['CUSTOMER', 'MANAGER', 'ADMIN'] as const) {
      const email = `${role.toLowerCase()}@example.com`;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email,
          password: 'Sup3r-secret-pass',
          firstName: 'Test',
          lastName: 'User',
        })
        .expect(201);
      tokens[role] = (
        res.body as { data: { accessToken: string } }
      ).data.accessToken;
      await prisma.user.update({ where: { email }, data: { role } });
    }
  });

  afterAll(async () => {
    await app.close();
    await db.close();
  });

  beforeEach(() => {
    storage.files.clear();
    storage.failing = false;
  });

  describe('access', () => {
    it('needs a login', async () => {
      await upload(null, { content: PNG }).expect(401);
    });

    it('is closed to customers, and nothing is stored', async () => {
      await upload('CUSTOMER', { content: PNG }).expect(403);
      expect(storage.files.size).toBe(0);
    });

    it.each(['MANAGER', 'ADMIN'] as const)('is open to %s', async (role) => {
      await upload(role, { content: PNG }).expect(201);
    });
  });

  describe('a valid image', () => {
    it.each([
      ['PNG', PNG, 'image/png', 'png'],
      ['JPEG', JPEG, 'image/jpeg', 'jpg'],
      ['WebP', WEBP, 'image/webp', 'webp'],
    ])(
      'stores a %s and returns its address',
      async (_n, content, type, ext) => {
        const res = await upload('ADMIN', { content }).expect(201);

        const { url } = body(res).data;
        const key = storage.keyFor(url);
        expect(key).toMatch(new RegExp(`^images/[0-9a-f-]{36}\\.${ext}$`));
        expect(storage.files.get(key!)).toEqual({
          body: content,
          contentType: type,
        });
      },
    );

    it('trusts the content, not the name or the type the client sends', async () => {
      const res = await upload('ADMIN', {
        content: JPEG,
        name: 'totally-a.png',
        type: 'image/png',
      }).expect(201);
      const key = storage.keyFor(body(res).data.url);
      expect(key).toMatch(/\.jpg$/);
      expect(storage.files.get(key!)?.contentType).toBe('image/jpeg');
    });

    it('gives every upload its own address, even for the same file', async () => {
      const first = body(await upload('ADMIN', { content: PNG })).data.url;
      const second = body(await upload('ADMIN', { content: PNG })).data.url;
      expect(first).not.toBe(second);
      expect(storage.files.size).toBe(2);
    });
  });

  describe('a file that is not an acceptable image', () => {
    it('rejects an SVG (it can carry scripts)', async () => {
      const res = await upload('ADMIN', {
        content: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
        name: 'logo.svg',
        type: 'image/svg+xml',
      }).expect(422);
      expect(body(res).details?.[0]?.field).toBe('file');
      expect(storage.files.size).toBe(0);
    });

    it('rejects a script that is labelled as a PNG', async () => {
      const res = await upload('ADMIN', {
        content: Buffer.from('<script>alert(1)</script>'),
      }).expect(422);
      expect(body(res).details?.[0]?.message).toMatch(/JPEG, PNG or WebP/);
      expect(storage.files.size).toBe(0);
    });

    it('rejects an empty file', async () => {
      await upload('ADMIN', { content: Buffer.alloc(0) }).expect(422);
      expect(storage.files.size).toBe(0);
    });

    it('rejects a request without a file', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/media')
        .set('Authorization', `Bearer ${tokens.ADMIN}`)
        .field('note', 'no file here')
        .expect(422);
      expect(body(res).details?.[0]?.field).toBe('file');
    });

    it('rejects a file in the wrong field', async () => {
      const res = await upload('ADMIN', { content: PNG, field: 'photo' });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(storage.files.size).toBe(0);
    });

    it('rejects a file over 5 MB with 413', async () => {
      const big = Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES)]);
      await upload('ADMIN', { content: big }).expect(413);
      expect(storage.files.size).toBe(0);
    });

    it('accepts a file just under 5 MB', async () => {
      const large = Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES - 1024)]);
      await upload('ADMIN', { content: large }).expect(201);
    });
  });

  it('answers with a server error when storage fails, not with an address', async () => {
    storage.failing = true;
    const res = await upload('ADMIN', { content: PNG });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(res.body).not.toHaveProperty('data.url');
  });
});
