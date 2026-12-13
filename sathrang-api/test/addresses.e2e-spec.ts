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

const HOME = {
  label: 'Home',
  fullName: 'Anna Rossi',
  phone: '+39 333 1234567',
  line1: 'Via Roma 1',
  line2: null,
  city: 'Papozze',
  region: 'RO',
  postalCode: '45010',
  country: 'IT',
};
const OFFICE = {
  ...HOME,
  label: 'Office',
  line1: 'Via Milano 5',
  city: 'Rovigo',
};

interface AddressBody {
  id: string;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
  [key: string]: unknown;
}

describe('Addresses: /me/addresses (e2e)', () => {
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

  async function register(user = ANNA): Promise<string> {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    return res.body.data.accessToken as string;
  }

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const list = (token: string) =>
    http().get('/api/v1/me/addresses').set(auth(token));
  const create = (token: string, body: Record<string, unknown>) =>
    http().post('/api/v1/me/addresses').set(auth(token)).send(body);
  const patch = (token: string, id: string, body: Record<string, unknown>) =>
    http().patch(`/api/v1/me/addresses/${id}`).set(auth(token)).send(body);
  const remove = (token: string, id: string) =>
    http().delete(`/api/v1/me/addresses/${id}`).set(auth(token));

  async function add(token: string, body: Record<string, unknown> = HOME) {
    const res = await create(token, body).expect(201);
    return res.body.data as AddressBody;
  }

  /** A user with addresses has exactly one default of each kind. */
  async function expectOneDefaultOfEach(token: string) {
    const res = await list(token).expect(200);
    const all = res.body.data as AddressBody[];
    expect(all.filter((a) => a.isDefaultShipping)).toHaveLength(1);
    expect(all.filter((a) => a.isDefaultBilling)).toHaveLength(1);
  }

  describe('GET /me/addresses', () => {
    it('needs an access token', async () => {
      await http().get('/api/v1/me/addresses').expect(401);
    });

    it('returns an empty list for a new user', async () => {
      const token = await register();

      const res = await list(token).expect(200);

      expect(res.body.data).toEqual([]);
    });

    it("returns only the logged-in user's addresses, oldest first", async () => {
      const anna = await register(ANNA);
      const marco = await register(MARCO);
      const first = await add(anna, HOME);
      const second = await add(anna, OFFICE);
      await add(marco, { ...HOME, label: 'Marco home' });

      const res = await list(anna).expect(200);

      expect(res.body.data.map((a: AddressBody) => a.id)).toEqual([
        first.id,
        second.id,
      ]);
    });
  });

  describe('POST /me/addresses', () => {
    it('needs an access token', async () => {
      await http().post('/api/v1/me/addresses').send(HOME).expect(401);
    });

    it('creates an address and returns it without owner or timestamps', async () => {
      const token = await register();

      const res = await create(token, {
        ...HOME,
        fullName: '  Anna Rossi ',
        country: 'it',
      }).expect(201);

      expect(res.body.data).toEqual({
        id: expect.any(String),
        ...HOME,
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
      expect(res.body.data).not.toHaveProperty('userId');
      expect(res.body.data).not.toHaveProperty('createdAt');
    });

    it('makes the first address the default for both, whatever is sent', async () => {
      const token = await register();

      const first = await add(token, {
        ...HOME,
        isDefaultShipping: false,
        isDefaultBilling: false,
      });

      expect(first).toMatchObject({
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
    });

    it('keeps the defaults when a later address does not ask for them', async () => {
      const token = await register();
      const first = await add(token, HOME);

      const second = await add(token, OFFICE);

      expect(second).toMatchObject({
        isDefaultShipping: false,
        isDefaultBilling: false,
      });
      const res = await list(token).expect(200);
      expect(res.body.data[0]).toMatchObject({
        id: first.id,
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
    });

    it('moves a default to a new address that asks for it, one kind at a time', async () => {
      const token = await register();
      const first = await add(token, HOME);

      const second = await add(token, { ...OFFICE, isDefaultShipping: true });

      expect(second).toMatchObject({
        isDefaultShipping: true,
        isDefaultBilling: false,
      });
      const res = await list(token).expect(200);
      expect(
        res.body.data.find((a: AddressBody) => a.id === first.id),
      ).toMatchObject({
        isDefaultShipping: false,
        isDefaultBilling: true,
      });
      await expectOneDefaultOfEach(token);
    });

    it('never touches the defaults of another user', async () => {
      const anna = await register(ANNA);
      const marco = await register(MARCO);
      await add(marco, HOME);

      await add(anna, HOME);
      await add(anna, {
        ...OFFICE,
        isDefaultShipping: true,
        isDefaultBilling: true,
      });

      const res = await list(marco).expect(200);
      expect(res.body.data[0]).toMatchObject({
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
    });

    it('needs the required fields, and says which are missing', async () => {
      const token = await register();

      const res = await create(token, { label: 'Home' }).expect(422);

      const fields = res.body.details.map((d: { field: string }) => d.field);
      expect(fields).toEqual(
        expect.arrayContaining([
          'fullName',
          'line1',
          'city',
          'postalCode',
          'country',
        ]),
      );
      expect(fields).not.toContain('label');
      expect(prisma.addresses).toHaveLength(0);
    });

    it('rejects a bad country, a bad phone and flags that are not booleans', async () => {
      const token = await register();

      const country = await create(token, { ...HOME, country: 'Italy' }).expect(
        422,
      );
      expect(country.body.details[0].field).toBe('country');
      const phone = await create(token, { ...HOME, phone: 'call me' }).expect(
        422,
      );
      expect(phone.body.details[0].field).toBe('phone');
      // The string "false" must not count as true.
      const flag = await create(token, {
        ...HOME,
        isDefaultShipping: 'false',
      }).expect(422);
      expect(flag.body.details[0].field).toBe('isDefaultShipping');
      await create(token, { ...HOME, line1: '   ' }).expect(422);
    });

    it('rejects an owner or an id in the body', async () => {
      const token = await register();

      await create(token, { ...HOME, userId: 'someone-else' }).expect(422);
      await create(token, { ...HOME, id: 'my-own-id' }).expect(422);
    });

    it('allows 20 addresses and refuses the 21st', async () => {
      const token = await register();
      for (let i = 0; i < 20; i++) {
        await add(token, { ...HOME, line1: `Via Roma ${i}` });
      }

      const res = await create(token, HOME).expect(409);

      expect(res.body.error).toBe('ADDRESS_LIMIT_REACHED');
      expect(prisma.addresses).toHaveLength(20);
    });
  });

  describe('PATCH /me/addresses/:id', () => {
    it('changes only the fields that are sent', async () => {
      const token = await register();
      const home = await add(token, HOME);

      const res = await patch(token, home.id, {
        city: ' Rovigo ',
        country: 'de',
      }).expect(200);

      expect(res.body.data).toMatchObject({
        ...HOME,
        city: 'Rovigo',
        country: 'DE',
        isDefaultShipping: true,
      });
    });

    it('clears label, phone, line2 and region with null', async () => {
      const token = await register();
      const home = await add(token, { ...HOME, line2: 'Floor 2' });

      const res = await patch(token, home.id, {
        label: null,
        phone: null,
        line2: null,
        region: null,
      }).expect(200);

      expect(res.body.data).toMatchObject({
        label: null,
        phone: null,
        line2: null,
        region: null,
        line1: 'Via Roma 1',
      });
    });

    it('does not accept null or an empty value for the required fields', async () => {
      const token = await register();
      const home = await add(token, HOME);

      for (const body of [
        { fullName: null },
        { line1: '' },
        { city: '  ' },
        { postalCode: null },
        { country: null },
      ]) {
        await patch(token, home.id, body).expect(422);
      }
      const res = await list(token).expect(200);
      expect(res.body.data[0]).toMatchObject({
        line1: 'Via Roma 1',
        city: 'Papozze',
      });
    });

    it('rejects an empty body and unknown fields', async () => {
      const token = await register();
      const home = await add(token, HOME);

      const empty = await patch(token, home.id, {}).expect(422);
      expect(empty.body.details[0].field).toBe('body');
      await patch(token, home.id, { userId: 'x' }).expect(422);
      await patch(token, home.id, { id: 'x' }).expect(422);
    });

    it('moves the default when another address is made the default', async () => {
      const token = await register();
      const home = await add(token, HOME);
      const office = await add(token, OFFICE);

      const res = await patch(token, office.id, {
        isDefaultShipping: true,
        isDefaultBilling: true,
      }).expect(200);

      expect(res.body.data).toMatchObject({
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
      const all = (await list(token).expect(200)).body.data as AddressBody[];
      expect(all.find((a) => a.id === home.id)).toMatchObject({
        isDefaultShipping: false,
        isDefaultBilling: false,
      });
      await expectOneDefaultOfEach(token);
    });

    it('refuses to unset the current default, and changes nothing', async () => {
      const token = await register();
      const home = await add(token, HOME);
      await add(token, OFFICE);

      const res = await patch(token, home.id, {
        city: 'Changed',
        isDefaultShipping: false,
      }).expect(422);

      expect(res.body.details[0].field).toBe('isDefaultShipping');
      const all = (await list(token).expect(200)).body.data as AddressBody[];
      expect(all[0]).toMatchObject({
        city: 'Papozze',
        isDefaultShipping: true,
      });
      await expectOneDefaultOfEach(token);
    });

    it('accepts false on an address that is not the default', async () => {
      const token = await register();
      await add(token, HOME);
      const office = await add(token, OFFICE);

      await patch(token, office.id, {
        isDefaultShipping: false,
        isDefaultBilling: false,
      }).expect(200);

      await expectOneDefaultOfEach(token);
    });

    it('answers 404 for an address of someone else, and changes nothing', async () => {
      const anna = await register(ANNA);
      const marco = await register(MARCO);
      const annas = await add(anna, HOME);

      const res = await patch(marco, annas.id, { city: 'Hacked' }).expect(404);

      expect(res.body.error).toBe('NOT_FOUND');
      expect(prisma.addresses[0].city).toBe('Papozze');
    });

    it('answers 404 for an unknown id and 400 for a malformed one', async () => {
      const token = await register();

      await patch(token, '3f2b1c0e-8a4d-4b7e-9c1a-5d6e7f8a9b0c', {
        city: 'X',
      }).expect(404);
      await patch(token, 'not-a-uuid', { city: 'X' }).expect(400);
    });
  });

  describe('DELETE /me/addresses/:id', () => {
    it('needs an access token', async () => {
      await http()
        .delete('/api/v1/me/addresses/3f2b1c0e-8a4d-4b7e-9c1a-5d6e7f8a9b0c')
        .expect(401);
    });

    it('deletes an address that is not a default', async () => {
      const token = await register();
      await add(token, HOME);
      const office = await add(token, OFFICE);

      const res = await remove(token, office.id).expect(204);

      expect(res.text).toBe('');
      expect((await list(token)).body.data).toHaveLength(1);
    });

    it('refuses to delete a default while other addresses exist', async () => {
      const token = await register();
      const home = await add(token, HOME);
      await add(token, OFFICE);

      const res = await remove(token, home.id).expect(409);

      expect(res.body.error).toBe('ADDRESS_IS_DEFAULT');
      expect((await list(token)).body.data).toHaveLength(2);
    });

    it('refuses when the address is only the default for shipping or only for billing', async () => {
      const token = await register();
      const home = await add(token, HOME);
      const office = await add(token, { ...OFFICE, isDefaultShipping: true });

      // `home` is still the default billing address.
      await remove(token, home.id).expect(409);
      // `office` is the default shipping address.
      await remove(token, office.id).expect(409);
    });

    it('allows it once the default has been moved', async () => {
      const token = await register();
      const home = await add(token, HOME);
      const office = await add(token, OFFICE);
      await patch(token, office.id, {
        isDefaultShipping: true,
        isDefaultBilling: true,
      }).expect(200);

      await remove(token, home.id).expect(204);

      await expectOneDefaultOfEach(token);
    });

    it('allows deleting the only address, even though it is the default', async () => {
      const token = await register();
      const home = await add(token, HOME);

      await remove(token, home.id).expect(204);

      expect((await list(token)).body.data).toEqual([]);
      // The next address becomes the default again.
      const next = await add(token, OFFICE);
      expect(next).toMatchObject({
        isDefaultShipping: true,
        isDefaultBilling: true,
      });
    });

    it('answers 404 the second time, and for an address of someone else', async () => {
      const anna = await register(ANNA);
      const marco = await register(MARCO);
      const annas = await add(anna, HOME);

      await remove(marco, annas.id).expect(404);
      expect(prisma.addresses).toHaveLength(1);

      await remove(anna, annas.id).expect(204);
      await remove(anna, annas.id).expect(404);
    });
  });
});
