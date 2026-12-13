import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';
import {
  createFakePrisma,
  makeBrand,
  makeCategory,
  type FakePrisma,
} from './helpers/fake-prisma';

describe('Catalog: brands and categories (e2e)', () => {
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

  describe('brands', () => {
    it('lists active brands by name, to anybody without a token', async () => {
      prisma.brands.push(
        makeBrand({ name: 'Stone & Sage', slug: 'stone-and-sage' }),
        makeBrand({
          name: 'Aroma Atelier',
          slug: 'aroma-atelier',
          description: 'Oils',
        }),
        makeBrand({ name: 'Retired', slug: 'retired', isActive: false }),
      );

      const res = await http().get('/api/v1/brands').expect(200);

      expect(res.body.data.map((b: { slug: string }) => b.slug)).toEqual([
        'aroma-atelier',
        'stone-and-sage',
      ]);
      expect(res.body.data[0]).toEqual({
        id: expect.any(String),
        name: 'Aroma Atelier',
        slug: 'aroma-atelier',
        description: 'Oils',
        logoUrl: null,
      });
    });

    it('returns an empty list when there are no brands', async () => {
      const res = await http().get('/api/v1/brands').expect(200);
      expect(res.body.data).toEqual([]);
    });

    it('does not expose internal fields', async () => {
      prisma.brands.push(makeBrand());

      const res = await http().get('/api/v1/brands').expect(200);

      expect(Object.keys(res.body.data[0]).sort()).toEqual([
        'description',
        'id',
        'logoUrl',
        'name',
        'slug',
      ]);
    });

    it('returns one brand by slug', async () => {
      prisma.brands.push(
        makeBrand({ name: 'Ganga Craft', slug: 'ganga-craft' }),
      );

      const res = await http().get('/api/v1/brands/ganga-craft').expect(200);

      expect(res.body.data).toMatchObject({
        name: 'Ganga Craft',
        slug: 'ganga-craft',
      });
    });

    it('answers 404 for an unknown or an inactive brand', async () => {
      prisma.brands.push(makeBrand({ slug: 'retired', isActive: false }));

      const unknown = await http().get('/api/v1/brands/nope').expect(404);
      expect(unknown.body.error).toBe('NOT_FOUND');
      await http().get('/api/v1/brands/retired').expect(404);
    });
  });

  describe('categories', () => {
    function seedTree() {
      const incense = makeCategory({
        name: 'Incense',
        slug: 'incense',
        position: 1,
      });
      const sticks = makeCategory({
        name: 'Incense Sticks',
        slug: 'incense-sticks',
        parentId: incense.id,
        position: 1,
      });
      const resins = makeCategory({
        name: 'Resins',
        slug: 'resins',
        parentId: incense.id,
        position: 0,
      });
      const minerals = makeCategory({
        name: 'Minerals',
        slug: 'minerals',
        position: 0,
      });
      prisma.categories.push(incense, sticks, resins, minerals);
      return { incense, sticks, resins, minerals };
    }

    it('returns the nested tree, ordered, to anybody without a token', async () => {
      seedTree();

      const res = await http().get('/api/v1/categories').expect(200);

      const tree = res.body.data;
      expect(tree.map((c: { slug: string }) => c.slug)).toEqual([
        'minerals',
        'incense',
      ]);
      expect(tree[1].children.map((c: { slug: string }) => c.slug)).toEqual([
        'resins',
        'incense-sticks',
      ]);
      expect(tree[1]).toEqual({
        id: expect.any(String),
        name: 'Incense',
        slug: 'incense',
        description: null,
        imageUrl: null,
        children: expect.any(Array),
      });
      expect(JSON.stringify(res.body)).not.toMatch(
        /parentId|isActive|position/,
      );
    });

    it('hides an inactive category together with everything below it', async () => {
      const { incense } = seedTree();
      incense.isActive = false;

      const res = await http().get('/api/v1/categories').expect(200);

      expect(res.body.data.map((c: { slug: string }) => c.slug)).toEqual([
        'minerals',
      ]);
      expect(JSON.stringify(res.body)).not.toContain('resins');
    });

    it('returns an empty tree when there are no categories', async () => {
      const res = await http().get('/api/v1/categories').expect(200);
      expect(res.body.data).toEqual([]);
    });

    it('returns a category with its breadcrumb and direct children', async () => {
      seedTree();

      const res = await http()
        .get('/api/v1/categories/incense-sticks')
        .expect(200);

      expect(res.body.data).toEqual({
        id: expect.any(String),
        name: 'Incense Sticks',
        slug: 'incense-sticks',
        description: null,
        imageUrl: null,
        breadcrumb: [
          { name: 'Incense', slug: 'incense' },
          { name: 'Incense Sticks', slug: 'incense-sticks' },
        ],
        children: [],
      });
    });

    it('lists the children of a top-level category', async () => {
      seedTree();

      const res = await http().get('/api/v1/categories/incense').expect(200);

      expect(res.body.data.breadcrumb).toEqual([
        { name: 'Incense', slug: 'incense' },
      ]);
      expect(
        res.body.data.children.map((c: { slug: string }) => c.slug),
      ).toEqual(['resins', 'incense-sticks']);
    });

    it('answers 404 for an unknown slug', async () => {
      seedTree();

      const res = await http().get('/api/v1/categories/nope').expect(404);

      expect(res.body.error).toBe('NOT_FOUND');
    });

    it('answers 404 for an inactive category and for one below an inactive parent', async () => {
      const { incense, resins } = seedTree();
      resins.isActive = false;
      await http().get('/api/v1/categories/resins').expect(404);

      resins.isActive = true;
      incense.isActive = false;
      await http().get('/api/v1/categories/incense').expect(404);
      await http().get('/api/v1/categories/resins').expect(404);
    });
  });
});
