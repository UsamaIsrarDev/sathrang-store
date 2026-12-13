import { ConflictException, NotFoundException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { PrismaService } from '../../prisma/prisma.service';
import { AddressesService, MAX_ADDRESSES_PER_USER } from './addresses.service';
import type { CreateAddressDto } from './dto/create-address.dto';

const dto = {
  fullName: 'Anna Rossi',
  line1: 'Via Roma 1',
  city: 'Papozze',
  postalCode: '45010',
  country: 'IT',
} as CreateAddressDto;

const owned = (change: Record<string, unknown> = {}) => ({
  id: 'addr-1',
  userId: 'user-1',
  isDefaultShipping: false,
  isDefaultBilling: false,
  ...change,
});

describe('AddressesService', () => {
  const address = {
    count: jest.fn(),
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  };
  const queryRaw = jest.fn();
  const tx = { address, $queryRaw: queryRaw };
  const prisma = { address, $transaction: jest.fn() };
  let service: AddressesService;

  const writes = () => [
    address.create,
    address.update,
    address.updateMany,
    address.delete,
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) =>
      Promise.resolve(cb(tx)),
    );
    queryRaw.mockResolvedValue([]);
    address.updateMany.mockResolvedValue({ count: 0 });
    service = new AddressesService(prisma as unknown as PrismaService);
  });

  it("lists only the owner's addresses, oldest first", async () => {
    address.findMany.mockResolvedValue([]);

    await service.list('user-1');

    expect(address.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  });

  describe('locking', () => {
    it('locks the user row before reading anything, in every write', async () => {
      address.count.mockResolvedValue(1);
      address.create.mockResolvedValue({});
      address.findFirst.mockResolvedValue(owned());
      address.update.mockResolvedValue({});
      address.delete.mockResolvedValue({});

      await service.create('user-1', dto);
      await service.update('user-1', 'addr-1', { city: 'X' });
      await service.remove('user-1', 'addr-1');

      expect(queryRaw).toHaveBeenCalledTimes(3);
      const lockCalls = queryRaw.mock.invocationCallOrder;
      const firstReads = [
        address.count.mock.invocationCallOrder[0],
        address.findFirst.mock.invocationCallOrder[0],
        address.findFirst.mock.invocationCallOrder[1],
      ];
      expect(lockCalls[0]).toBeLessThan(firstReads[0]);
      expect(lockCalls[1]).toBeLessThan(firstReads[1]);
      expect(lockCalls[2]).toBeLessThan(firstReads[2]);
    });

    it('locks the row of the logged-in user', async () => {
      address.count.mockResolvedValue(1);
      address.create.mockResolvedValue({});

      await service.create('user-1', dto);

      const [strings, ...values] = queryRaw.mock.calls[0];
      expect(strings.join('?')).toMatch(
        /FROM "User" WHERE id = \?::uuid FOR UPDATE/,
      );
      expect(values).toEqual(['user-1']);
    });
  });

  describe('a refused request writes nothing', () => {
    it('refuses a 21st address', async () => {
      address.count.mockResolvedValue(MAX_ADDRESSES_PER_USER);

      await expect(service.create('user-1', dto)).rejects.toMatchObject({
        response: { error: 'ADDRESS_LIMIT_REACHED' },
      });
      writes().forEach((write) => expect(write).not.toHaveBeenCalled());
    });

    it('refuses to unset the default shipping address', async () => {
      address.findFirst.mockResolvedValue(owned({ isDefaultShipping: true }));

      await expect(
        service.update('user-1', 'addr-1', { isDefaultShipping: false }),
      ).rejects.toThrow(FieldValidationException);
      writes().forEach((write) => expect(write).not.toHaveBeenCalled());
    });

    it('refuses to unset the default billing address', async () => {
      address.findFirst.mockResolvedValue(owned({ isDefaultBilling: true }));

      await expect(
        service.update('user-1', 'addr-1', { isDefaultBilling: false }),
      ).rejects.toThrow(FieldValidationException);
      writes().forEach((write) => expect(write).not.toHaveBeenCalled());
    });

    it("answers not found for an address that is not the user's", async () => {
      address.findFirst.mockResolvedValue(null);

      await expect(
        service.update('user-1', 'x', { city: 'A' }),
      ).rejects.toThrow(NotFoundException);
      await expect(service.remove('user-1', 'x')).rejects.toThrow(
        NotFoundException,
      );
      expect(address.findFirst).toHaveBeenCalledWith({
        where: { id: 'x', userId: 'user-1' },
      });
      writes().forEach((write) => expect(write).not.toHaveBeenCalled());
    });

    it('refuses to delete a default when there are other addresses', async () => {
      address.findFirst.mockResolvedValue(owned({ isDefaultBilling: true }));
      address.count.mockResolvedValue(2);

      await expect(service.remove('user-1', 'addr-1')).rejects.toThrow(
        ConflictException,
      );
      expect(address.count).toHaveBeenCalledWith({
        where: { userId: 'user-1', id: { not: 'addr-1' } },
      });
      expect(address.delete).not.toHaveBeenCalled();
    });
  });

  it('deletes a default that is the only address', async () => {
    address.findFirst.mockResolvedValue(owned({ isDefaultShipping: true }));
    address.count.mockResolvedValue(0);
    address.delete.mockResolvedValue({});

    await service.remove('user-1', 'addr-1');

    expect(address.delete).toHaveBeenCalledWith({ where: { id: 'addr-1' } });
  });

  it('does not move a default that the address already has', async () => {
    address.findFirst.mockResolvedValue(owned({ isDefaultShipping: true }));
    address.update.mockResolvedValue({});

    await service.update('user-1', 'addr-1', { isDefaultShipping: true });

    expect(address.updateMany).not.toHaveBeenCalled();
  });
});
