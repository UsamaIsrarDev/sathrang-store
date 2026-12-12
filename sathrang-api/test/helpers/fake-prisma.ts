import { randomUUID } from 'node:crypto';
import type { Role, User, UserStatus } from '../../src/generated/prisma/client';

type NewUser = {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  country?: string | null;
  role?: Role;
};

/**
 * A tiny in-memory stand-in for the user table, so e2e tests run the real
 * services without PostgreSQL. It copies the two behaviours the code relies
 * on: defaults for role and status, and a `P2002` error for a duplicate email.
 */
export function createFakePrisma() {
  const users: User[] = [];

  const prisma = {
    users,
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      create: jest.fn(({ data }: { data: NewUser }) => {
        if (users.some((u) => u.email === data.email)) {
          return Promise.reject(
            Object.assign(new Error('Unique constraint failed'), {
              code: 'P2002',
            }),
          );
        }
        const now = new Date();
        const user: User = {
          id: randomUUID(),
          email: data.email,
          passwordHash: data.passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone ?? null,
          country: data.country ?? null,
          role: data.role ?? 'CUSTOMER',
          status: 'ACTIVE' as UserStatus,
          emailVerifiedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        users.push(user);
        return Promise.resolve(user);
      }),
      findUnique: jest.fn(
        ({ where }: { where: { id?: string; email?: string } }) =>
          Promise.resolve(
            users.find(
              (u) =>
                (where.id !== undefined && u.id === where.id) ||
                (where.email !== undefined && u.email === where.email),
            ) ?? null,
          ),
      ),
    },
  };
  return prisma;
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;
