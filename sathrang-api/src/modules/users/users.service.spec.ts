import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const user = {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: { user } }],
    }).compile();
    service = module.get(UsersService);
  });

  it('creates a user with the given data', async () => {
    const data = {
      email: 'a@b.co',
      passwordHash: 'hash',
      firstName: 'A',
      lastName: 'B',
    };
    user.create.mockResolvedValue({ id: '1', ...data });

    await expect(service.create(data)).resolves.toMatchObject({ id: '1' });
    expect(user.create).toHaveBeenCalledWith({ data });
  });

  it('finds a user by email', async () => {
    user.findUnique.mockResolvedValue({ id: '1' });

    await service.findByEmail('a@b.co');

    expect(user.findUnique).toHaveBeenCalledWith({
      where: { email: 'a@b.co' },
    });
  });

  it('finds a user by id and returns null when missing', async () => {
    user.findUnique.mockResolvedValue(null);

    await expect(service.findById('1')).resolves.toBeNull();
    expect(user.findUnique).toHaveBeenCalledWith({ where: { id: '1' } });
  });

  describe('updatePasswordHash', () => {
    it('stores only the hash of the given user', async () => {
      user.update.mockResolvedValue({});

      await service.updatePasswordHash('user-1', 'new-hash');

      expect(user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { passwordHash: 'new-hash' },
      });
    });

    it('writes through the transaction client when one is given', async () => {
      const txUser = { update: jest.fn().mockResolvedValue({}) };

      await service.updatePasswordHash('user-1', 'new-hash', {
        user: txUser,
      } as never);

      expect(txUser.update).toHaveBeenCalledTimes(1);
      expect(user.update).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile', () => {
    it('writes the given fields and leaves undefined ones out', async () => {
      user.update.mockResolvedValue({});

      await service.updateProfile('user-1', {
        firstName: 'Giulia',
        phone: null,
      });

      expect(user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          firstName: 'Giulia',
          lastName: undefined,
          phone: null,
          country: undefined,
        },
      });
    });

    it('cannot be used to change the email, role or status', async () => {
      user.update.mockResolvedValue({});

      await service.updateProfile('user-1', {
        email: 'x@y.zz',
        role: 'ADMIN',
        status: 'ACTIVE',
      } as never);

      const { data } = user.update.mock.calls[0][0];
      expect(Object.keys(data).sort()).toEqual([
        'country',
        'firstName',
        'lastName',
        'phone',
      ]);
    });
  });
});
