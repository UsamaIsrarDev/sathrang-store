import { randomUUID } from 'node:crypto';
import type {
  Role,
  Session,
  User,
  UserStatus,
} from '../../src/generated/prisma/client';

type NewUser = {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  country?: string | null;
  role?: Role;
};

type NewSession = {
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  userAgent?: string | null;
  ip?: string | null;
  expiresAt: Date;
};

type SessionFilter = Partial<
  Pick<Session, 'id' | 'userId' | 'familyId' | 'refreshTokenHash'>
> & { revokedAt?: null };

function matches(session: Session, where: SessionFilter): boolean {
  return (
    (where.id === undefined || session.id === where.id) &&
    (where.userId === undefined || session.userId === where.userId) &&
    (where.familyId === undefined || session.familyId === where.familyId) &&
    (where.refreshTokenHash === undefined ||
      session.refreshTokenHash === where.refreshTokenHash) &&
    (where.revokedAt === undefined || session.revokedAt === null)
  );
}

/**
 * A tiny in-memory stand-in for the user and session tables, so e2e tests run
 * the real services without PostgreSQL. It copies the behaviours the code
 * relies on: defaults for role and status, a `P2002` error for a duplicate
 * email, and `updateMany` counting only the rows that matched.
 */
export function createFakePrisma() {
  const users: User[] = [];
  const sessions: Session[] = [];

  const user = {
    create: jest.fn(({ data }: { data: NewUser }) => {
      if (users.some((u) => u.email === data.email)) {
        return Promise.reject(
          Object.assign(new Error('Unique constraint failed'), {
            code: 'P2002',
          }),
        );
      }
      const now = new Date();
      const created: User = {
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
      users.push(created);
      return Promise.resolve(created);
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
  };

  const session = {
    create: jest.fn(({ data }: { data: NewSession }) => {
      if (sessions.some((s) => s.refreshTokenHash === data.refreshTokenHash)) {
        return Promise.reject(
          Object.assign(new Error('Unique constraint failed'), {
            code: 'P2002',
          }),
        );
      }
      const created: Session = {
        id: randomUUID(),
        userId: data.userId,
        familyId: data.familyId,
        refreshTokenHash: data.refreshTokenHash,
        userAgent: data.userAgent ?? null,
        ip: data.ip ?? null,
        expiresAt: data.expiresAt,
        revokedAt: null,
        createdAt: new Date(),
      };
      sessions.push(created);
      return Promise.resolve(created);
    }),
    // Supports the one lookup the code makes: by hash, with the user's status.
    findUnique: jest.fn(
      ({ where }: { where: { refreshTokenHash: string } }) => {
        const found = sessions.find(
          (s) => s.refreshTokenHash === where.refreshTokenHash,
        );
        const owner = found && users.find((u) => u.id === found.userId);
        return Promise.resolve(
          found && owner ? { ...found, user: { status: owner.status } } : null,
        );
      },
    ),
    updateMany: jest.fn(
      ({
        where,
        data,
      }: {
        where: SessionFilter;
        data: { revokedAt: Date };
      }) => {
        const hits = sessions.filter((s) => matches(s, where));
        hits.forEach((s) => (s.revokedAt = data.revokedAt));
        return Promise.resolve({ count: hits.length });
      },
    ),
  };

  return {
    users,
    sessions,
    user,
    session,
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    // Runs the callback against the same in-memory data. There is nothing to
    // roll back, which is enough because the code only writes at the end.
    $transaction: jest.fn(
      (
        callback: (tx: {
          user: typeof user;
          session: typeof session;
        }) => unknown,
      ) => Promise.resolve(callback({ user, session })),
    ),
  };
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;
