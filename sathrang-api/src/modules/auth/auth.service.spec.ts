import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { User } from '../../generated/prisma/client';
import type { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import type { PasswordService } from './password.service';

const dbUser: User = {
  id: 'user-1',
  email: 'anna@example.com',
  passwordHash: 'stored-hash',
  firstName: 'Anna',
  lastName: 'Rossi',
  phone: null,
  country: null,
  role: 'CUSTOMER',
  status: 'ACTIVE',
  emailVerifiedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('AuthService', () => {
  const users = { create: jest.fn(), findByEmail: jest.fn() };
  const passwords = {
    hash: jest.fn(),
    verify: jest.fn(),
    verifyDummy: jest.fn(),
  };
  const jwt = { signAsync: jest.fn() };
  let service: AuthService;

  beforeEach(() => {
    jest.resetAllMocks();
    jwt.signAsync.mockResolvedValue('signed.jwt.token');
    passwords.hash.mockResolvedValue('new-hash');
    passwords.verifyDummy.mockResolvedValue(false);
    service = new AuthService(
      users as unknown as UsersService,
      passwords as unknown as PasswordService,
      jwt as unknown as JwtService,
    );
  });

  describe('register', () => {
    const dto = {
      email: 'anna@example.com',
      password: 'Str0ng!Passw0rd',
      firstName: 'Anna',
      lastName: 'Rossi',
    };

    it('stores the hash (not the password) and returns a public user', async () => {
      users.create.mockResolvedValue(dbUser);

      const result = await service.register(dto);

      expect(users.create).toHaveBeenCalledWith(
        expect.objectContaining({ passwordHash: 'new-hash' }),
      );
      expect(JSON.stringify(users.create.mock.calls)).not.toContain(
        dto.password,
      );
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'user-1' });
      expect(result).toEqual({
        user: {
          id: 'user-1',
          email: 'anna@example.com',
          firstName: 'Anna',
          lastName: 'Rossi',
          role: 'CUSTOMER',
        },
        accessToken: 'signed.jwt.token',
      });
    });

    it('never passes a role to the database', async () => {
      users.create.mockResolvedValue(dbUser);

      await service.register({ ...dto, role: 'ADMIN' } as typeof dto);

      const [data] = users.create.mock.calls[0] as [Record<string, unknown>];
      expect(data).not.toHaveProperty('role');
    });

    it('turns a unique violation into 409', async () => {
      users.create.mockRejectedValue(
        Object.assign(new Error(), { code: 'P2002' }),
      );

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('lets other database errors through', async () => {
      const boom = new Error('connection lost');
      users.create.mockRejectedValue(boom);

      await expect(service.register(dto)).rejects.toBe(boom);
    });
  });

  describe('login', () => {
    const dto = { email: 'anna@example.com', password: 'Str0ng!Passw0rd' };

    it('returns the user and a token for the right password', async () => {
      users.findByEmail.mockResolvedValue(dbUser);
      passwords.verify.mockResolvedValue(true);

      const result = await service.login(dto);

      expect(passwords.verify).toHaveBeenCalledWith(
        'stored-hash',
        dto.password,
      );
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user.id).toBe('user-1');
    });

    it('rejects a wrong password with 401', async () => {
      users.findByEmail.mockResolvedValue(dbUser);
      passwords.verify.mockResolvedValue(false);

      await expect(service.login(dto)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('does the same hashing work for an unknown email', async () => {
      users.findByEmail.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toThrow(
        'Invalid email or password',
      );
      expect(passwords.verifyDummy).toHaveBeenCalledWith(dto.password);
      expect(passwords.verify).not.toHaveBeenCalled();
    });

    it('rejects a suspended user with 403, after the password check', async () => {
      users.findByEmail.mockResolvedValue({ ...dbUser, status: 'SUSPENDED' });
      passwords.verify.mockResolvedValue(true);

      await expect(service.login(dto)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('says 401, not 403, to a suspended user with the wrong password', async () => {
      users.findByEmail.mockResolvedValue({ ...dbUser, status: 'SUSPENDED' });
      passwords.verify.mockResolvedValue(false);

      await expect(service.login(dto)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});
