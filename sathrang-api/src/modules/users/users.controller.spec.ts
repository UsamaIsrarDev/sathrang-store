import { UnauthorizedException } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { User } from '../../generated/prisma/client';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

const user = {
  id: 'user-1',
  email: 'anna@example.com',
  passwordHash: 'hash',
  firstName: 'Anna',
  lastName: 'Rossi',
  phone: null,
  country: null,
  role: 'CUSTOMER',
  status: 'ACTIVE',
  emailVerifiedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as User;

describe('UsersController', () => {
  const users = { findById: jest.fn(), updateProfile: jest.fn() };
  let controller: UsersController;

  beforeEach(() => {
    jest.resetAllMocks();
    controller = new UsersController(users as unknown as UsersService);
  });

  it('answers 401 when the user is gone', async () => {
    users.findById.mockResolvedValue(null);

    await expect(controller.getProfile('user-1')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('passes only the sent fields on, so the others stay untouched', async () => {
    users.updateProfile.mockResolvedValue({ ...user, firstName: 'Giulia' });

    const result = await controller.updateProfile('user-1', {
      firstName: 'Giulia',
    });

    expect(users.updateProfile).toHaveBeenCalledWith('user-1', {
      firstName: 'Giulia',
      lastName: undefined,
      phone: undefined,
      country: undefined,
    });
    expect(result.firstName).toBe('Giulia');
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('keeps null, which clears a field, apart from undefined', async () => {
    users.updateProfile.mockResolvedValue(user);

    await controller.updateProfile('user-1', { phone: null });

    expect(users.updateProfile.mock.calls[0][1]).toMatchObject({ phone: null });
  });

  it('rejects a body with nothing to update', async () => {
    await expect(controller.updateProfile('user-1', {})).rejects.toThrow(
      FieldValidationException,
    );
    expect(users.updateProfile).not.toHaveBeenCalled();
  });
});
