import { Injectable } from '@nestjs/common';
import type { Prisma, User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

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

  /** Takes a hash, never a plain password. Pass `tx` to run inside a transaction. */
  async updatePasswordHash(
    id: string,
    passwordHash: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    await db.user.update({ where: { id }, data: { passwordHash } });
  }
}
