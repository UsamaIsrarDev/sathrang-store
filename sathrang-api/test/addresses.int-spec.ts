import type { PrismaClient } from '../src/generated/prisma/client';
import type { PrismaService } from '../src/prisma/prisma.service';
import { AddressesService } from '../src/modules/addresses/addresses.service';
import type { CreateAddressDto } from '../src/modules/addresses/dto/create-address.dto';
import { createTestDatabase, type TestDatabase } from './helpers/test-database';

// These tests need PostgreSQL: the point is to prove the row lock works, which
// an in-memory fake cannot do.
describe('AddressesService on a real database', () => {
  let db: TestDatabase;
  let prisma: PrismaClient;
  let service: AddressesService;
  let userId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    prisma = db.prisma;
    service = new AddressesService(prisma as unknown as PrismaService);
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
    const user = await prisma.user.create({
      data: {
        email: 'anna@example.com',
        passwordHash: 'not-a-real-hash',
        firstName: 'Anna',
        lastName: 'Rossi',
      },
    });
    userId = user.id;
  });

  const dto = (line1: string, change: Partial<CreateAddressDto> = {}) =>
    ({
      fullName: 'Anna Rossi',
      line1,
      city: 'Rome',
      postalCode: '00100',
      country: 'IT',
      ...change,
    }) as CreateAddressDto;

  async function defaults() {
    return {
      rows: await prisma.address.count({ where: { userId } }),
      shipping: await prisma.address.count({
        where: { userId, isDefaultShipping: true },
      }),
      billing: await prisma.address.count({
        where: { userId, isDefaultBilling: true },
      }),
    };
  }

  it('leaves one default of each kind when 12 addresses are created at once', async () => {
    const wantsBoth = { isDefaultShipping: true, isDefaultBilling: true };

    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        service.create(userId, dto(`Via ${i}`, wantsBoth)),
      ),
    );

    expect(await defaults()).toEqual({ rows: 12, shipping: 1, billing: 1 });
  });

  it('leaves one default when several addresses are made the default at once', async () => {
    const created = [];
    for (let i = 0; i < 6; i++) {
      created.push(await service.create(userId, dto(`Via ${i}`)));
    }

    await Promise.all(
      created.map((address) =>
        service.update(userId, address.id, {
          isDefaultShipping: true,
          isDefaultBilling: true,
        }),
      ),
    );

    expect(await defaults()).toEqual({ rows: 6, shipping: 1, billing: 1 });
  });

  it('never loses the default when addresses are created and deleted at once', async () => {
    const first = await service.create(userId, dto('Via first'));
    const extra = await Promise.all(
      [1, 2, 3].map((i) => service.create(userId, dto(`Via extra ${i}`))),
    );

    // The requests queue on the user's row lock in any order. The extra
    // addresses are not defaults, so they can always go. The default may only
    // go once it is the last address (decision 21), never while others exist.
    const results = await Promise.allSettled([
      service.remove(userId, first.id),
      ...extra.map((address) => service.remove(userId, address.id)),
    ]);

    expect(results.slice(1).map((r) => r.status)).toEqual([
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ]);
    expect(await defaults()).toEqual(
      results[0].status === 'rejected'
        ? { rows: 1, shipping: 1, billing: 1 }
        : { rows: 0, shipping: 0, billing: 0 },
    );
  });

  it('follows the rules end to end with real queries', async () => {
    const home = await service.create(userId, dto('Via home'));
    const office = await service.create(userId, dto('Via office'));
    expect(home).toMatchObject({
      isDefaultShipping: true,
      isDefaultBilling: true,
    });
    expect(office).toMatchObject({
      isDefaultShipping: false,
      isDefaultBilling: false,
    });

    await service.update(userId, office.id, { isDefaultShipping: true });
    const list = await service.list(userId);
    expect(
      list.map((a) => [a.line1, a.isDefaultShipping, a.isDefaultBilling]),
    ).toEqual([
      ['Via home', false, true],
      ['Via office', true, false],
    ]);

    await expect(service.remove(userId, home.id)).rejects.toMatchObject({
      response: { error: 'ADDRESS_IS_DEFAULT' },
    });
    await service.update(userId, office.id, { isDefaultBilling: true });
    await service.remove(userId, home.id);
    expect(await defaults()).toEqual({ rows: 1, shipping: 1, billing: 1 });
  });

  it('never shows or changes the addresses of another user', async () => {
    const other = await prisma.user.create({
      data: {
        email: 'marco@example.com',
        passwordHash: 'not-a-real-hash',
        firstName: 'Marco',
        lastName: 'Bianchi',
      },
    });
    const annas = await service.create(userId, dto('Via Anna'));

    expect(await service.list(other.id)).toEqual([]);
    await expect(
      service.update(other.id, annas.id, { city: 'Hacked' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(service.remove(other.id, annas.id)).rejects.toMatchObject({
      status: 404,
    });
    expect(
      (await prisma.address.findUniqueOrThrow({ where: { id: annas.id } }))
        .city,
    ).toBe('Rome');
  });

  it('deletes the addresses together with the user', async () => {
    await service.create(userId, dto('Via 1'));
    await service.create(userId, dto('Via 2'));

    await prisma.user.delete({ where: { id: userId } });

    expect(await prisma.address.count()).toBe(0);
  });
});
