import { randomUUID } from 'node:crypto';
import type {
  Address,
  Brand,
  Category,
  PasswordResetToken,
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

type NewResetToken = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

type ResetTokenFilter = Partial<
  Pick<PasswordResetToken, 'id' | 'userId' | 'tokenHash'>
> & {
  usedAt?: null;
  expiresAt?: { gt: Date };
  createdAt?: { gt: Date };
};

function tokenMatches(
  token: PasswordResetToken,
  where: ResetTokenFilter,
): boolean {
  return (
    (where.id === undefined || token.id === where.id) &&
    (where.userId === undefined || token.userId === where.userId) &&
    (where.tokenHash === undefined || token.tokenHash === where.tokenHash) &&
    (where.usedAt === undefined || token.usedAt === null) &&
    (where.expiresAt === undefined || token.expiresAt > where.expiresAt.gt) &&
    (where.createdAt === undefined || token.createdAt > where.createdAt.gt)
  );
}

type AddressFilter = {
  id?: string | { not: string };
  userId?: string;
  isDefaultShipping?: boolean;
  isDefaultBilling?: boolean;
};

function addressMatches(address: Address, where: AddressFilter): boolean {
  const idOk =
    where.id === undefined
      ? true
      : typeof where.id === 'string'
        ? address.id === where.id
        : address.id !== where.id.not;
  return (
    idOk &&
    (where.userId === undefined || address.userId === where.userId) &&
    (where.isDefaultShipping === undefined ||
      address.isDefaultShipping === where.isDefaultShipping) &&
    (where.isDefaultBilling === undefined ||
      address.isDefaultBilling === where.isDefaultBilling)
  );
}

// Prisma leaves a field alone when it is `undefined`, and sets it when `null`.
function defined<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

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
 * A tiny in-memory stand-in for the user, session and reset token tables, so e2e tests run
 * the real services without PostgreSQL. It copies the behaviours the code
 * relies on: defaults for role and status, a `P2002` error for a duplicate
 * email, and `updateMany` counting only the rows that matched.
 */
export function createFakePrisma() {
  const users: User[] = [];
  const sessions: Session[] = [];
  const resetTokens: PasswordResetToken[] = [];
  const addresses: Address[] = [];
  const brands: Brand[] = [];
  const categories: Category[] = [];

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
    update: jest.fn(
      ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<
          Pick<
            User,
            'passwordHash' | 'firstName' | 'lastName' | 'phone' | 'country'
          >
        >;
      }) => {
        const found = users.find((u) => u.id === where.id);
        if (!found) {
          return Promise.reject(
            Object.assign(new Error('Record not found'), { code: 'P2025' }),
          );
        }
        // Like Prisma, `undefined` means "leave the field alone".
        for (const [key, value] of Object.entries(data)) {
          if (value !== undefined) {
            Object.assign(found, { [key]: value });
          }
        }
        found.updatedAt = new Date();
        return Promise.resolve(found);
      },
    ),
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

  const passwordResetToken = {
    create: jest.fn(({ data }: { data: NewResetToken }) => {
      if (resetTokens.some((t) => t.tokenHash === data.tokenHash)) {
        return Promise.reject(
          Object.assign(new Error('Unique constraint failed'), {
            code: 'P2002',
          }),
        );
      }
      const created: PasswordResetToken = {
        id: randomUUID(),
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        usedAt: null,
        createdAt: new Date(),
      };
      resetTokens.push(created);
      return Promise.resolve(created);
    }),
    findUnique: jest.fn(({ where }: { where: { tokenHash: string } }) =>
      Promise.resolve(
        resetTokens.find((t) => t.tokenHash === where.tokenHash) ?? null,
      ),
    ),
    findFirst: jest.fn(({ where }: { where: ResetTokenFilter }) =>
      Promise.resolve(resetTokens.find((t) => tokenMatches(t, where)) ?? null),
    ),
    updateMany: jest.fn(
      ({
        where,
        data,
      }: {
        where: ResetTokenFilter;
        data: { usedAt: Date };
      }) => {
        const hits = resetTokens.filter((t) => tokenMatches(t, where));
        hits.forEach((t) => (t.usedAt = data.usedAt));
        return Promise.resolve({ count: hits.length });
      },
    ),
  };

  const address = {
    create: jest.fn(
      ({ data }: { data: Partial<Address> & { userId: string } }) => {
        const created = {
          id: randomUUID(),
          label: null,
          phone: null,
          line2: null,
          region: null,
          isDefaultShipping: false,
          isDefaultBilling: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...defined(data),
        } as Address;
        addresses.push(created);
        return Promise.resolve(created);
      },
    ),
    findMany: jest.fn(({ where }: { where: AddressFilter }) =>
      Promise.resolve(
        addresses
          .filter((a) => addressMatches(a, where))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      ),
    ),
    findFirst: jest.fn(({ where }: { where: AddressFilter }) =>
      Promise.resolve(addresses.find((a) => addressMatches(a, where)) ?? null),
    ),
    count: jest.fn(({ where }: { where: AddressFilter }) =>
      Promise.resolve(addresses.filter((a) => addressMatches(a, where)).length),
    ),
    update: jest.fn(
      ({ where, data }: { where: { id: string }; data: Partial<Address> }) => {
        const found = addresses.find((a) => a.id === where.id);
        if (!found) {
          return Promise.reject(
            Object.assign(new Error('Record not found'), { code: 'P2025' }),
          );
        }
        Object.assign(found, defined(data), { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    ),
    updateMany: jest.fn(
      ({ where, data }: { where: AddressFilter; data: Partial<Address> }) => {
        const hits = addresses.filter((a) => addressMatches(a, where));
        hits.forEach((a) => Object.assign(a, defined(data)));
        return Promise.resolve({ count: hits.length });
      },
    ),
    delete: jest.fn(({ where }: { where: { id: string } }) => {
      const index = addresses.findIndex((a) => a.id === where.id);
      if (index === -1) {
        return Promise.reject(
          Object.assign(new Error('Record not found'), { code: 'P2025' }),
        );
      }
      return Promise.resolve(addresses.splice(index, 1)[0]);
    }),
  };
  const brand = {
    findMany: jest.fn(
      ({
        where,
      }: {
        where?: { isActive?: boolean };
        orderBy?: { name: 'asc' };
      }) =>
        Promise.resolve(
          brands
            .filter(
              (b) =>
                where?.isActive === undefined || b.isActive === where.isActive,
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        ),
    ),
    findFirst: jest.fn(
      ({ where }: { where: { slug: string; isActive?: boolean } }) =>
        Promise.resolve(
          brands.find(
            (b) =>
              b.slug === where.slug &&
              (where.isActive === undefined || b.isActive === where.isActive),
          ) ?? null,
        ),
    ),
  };
  const category = {
    findMany: jest.fn(({ where }: { where?: { isActive?: boolean } }) =>
      Promise.resolve(
        categories.filter(
          (c) => where?.isActive === undefined || c.isActive === where.isActive,
        ),
      ),
    ),
  };
  const $queryRaw = jest.fn().mockResolvedValue([{ '?column?': 1 }]);

  return {
    users,
    sessions,
    resetTokens,
    addresses,
    address,
    brands,
    brand,
    categories,
    category,
    user,
    session,
    passwordResetToken,
    $queryRaw,
    // Runs the callback against the same in-memory data. There is nothing to
    // roll back, which is enough because the code only writes at the end.
    $transaction: jest.fn(
      (
        callback: (tx: {
          user: typeof user;
          session: typeof session;
          passwordResetToken: typeof passwordResetToken;
          address: typeof address;
          brand: typeof brand;
          category: typeof category;
          $queryRaw: typeof $queryRaw;
        }) => unknown,
      ) =>
        Promise.resolve(
          callback({
            user,
            session,
            passwordResetToken,
            address,
            brand,
            category,
            $queryRaw,
          }),
        ),
    ),
  };
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;

let counter = 0;
const now = new Date('2026-12-01T00:00:00Z');

/** A brand row with sensible defaults; override what the test cares about. */
export function makeBrand(change: Partial<Brand> = {}): Brand {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    name: `Brand ${counter}`,
    slug: `brand-${counter}`,
    description: null,
    logoUrl: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...change,
  };
}

/** A category row with sensible defaults; override what the test cares about. */
export function makeCategory(change: Partial<Category> = {}): Category {
  counter += 1;
  return {
    id: `00000000-0000-4000-9000-${String(counter).padStart(12, '0')}`,
    name: `Category ${counter}`,
    slug: `category-${counter}`,
    description: null,
    imageUrl: null,
    parentId: null,
    position: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...change,
  };
}
