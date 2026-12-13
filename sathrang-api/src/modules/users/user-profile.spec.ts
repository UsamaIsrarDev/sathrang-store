import type { User } from '../../generated/prisma/client';
import { toUserProfile } from './user-profile';

const user: User = {
  id: 'user-1',
  email: 'anna@example.com',
  passwordHash: '$argon2id$secret',
  firstName: 'Anna',
  lastName: 'Rossi',
  phone: '+39 333 1234567',
  country: 'IT',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  emailVerifiedAt: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  updatedAt: new Date('2026-12-02T10:00:00Z'),
};

describe('toUserProfile', () => {
  it('keeps the public fields and drops the rest', () => {
    const profile = toUserProfile(user);

    expect(profile).toEqual({
      id: 'user-1',
      email: 'anna@example.com',
      firstName: 'Anna',
      lastName: 'Rossi',
      phone: '+39 333 1234567',
      country: 'IT',
      role: 'CUSTOMER',
      emailVerified: false,
      createdAt: new Date('2026-12-01T10:00:00Z'),
    });
    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile).not.toHaveProperty('status');
  });

  it('turns the verification date into a boolean', () => {
    expect(
      toUserProfile({ ...user, emailVerifiedAt: new Date() }).emailVerified,
    ).toBe(true);
  });
});
