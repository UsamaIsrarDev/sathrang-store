import { Injectable } from '@nestjs/common';
import type { Prisma, User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface ProfileChanges {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  country?: string | null;
}

/**
 * Reads and writes users. Passwords arrive here already hashed: hashing is the
 * job of the auth module, so this service never sees a plain password.
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Throws a Prisma `P2002` error when the email is already taken. */
  create(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  /** The email must already be lowercase (the DTOs and the seed do that). */
  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /**
   * Changes only the fields that are given (`undefined` leaves a field alone).
   * `null` clears `phone` or `country`. Email, role and status are not
   * accepted here: they are not something a customer edits.
   */
  updateProfile(id: string, changes: ProfileChanges): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: {
        firstName: changes.firstName,
        lastName: changes.lastName,
        phone: changes.phone,
        country: changes.country,
      },
    });
  }

  /** Takes a hash, never a plain password. Pass `tx` to run inside a transaction. */
  async updatePasswordHash(
    id: string,
    passwordHash: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    await db.user.update({ where: { id }, data: { passwordHash } });
  }
}
