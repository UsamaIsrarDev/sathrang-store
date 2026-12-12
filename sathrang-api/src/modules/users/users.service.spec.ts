import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const user = {
    create: jest.fn(),
    findUnique: jest.fn(),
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
});
