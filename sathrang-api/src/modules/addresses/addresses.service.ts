import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { Address, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { CreateAddressDto } from './dto/create-address.dto';
import type { UpdateAddressDto } from './dto/update-address.dto';

export const MAX_ADDRESSES_PER_USER = 20;

/**
 * A customer's saved addresses. Rules:
 * - Every query is limited to the owner. Someone else's address is a plain
 *   "not found", so an id cannot be used to learn that it exists.
 * - A user with addresses has exactly one default shipping and one default
 *   billing address. The first address is both. Making another address the
 *   default moves the flag, in the same transaction.
 * - Every write first locks the user's row, so two requests at the same time
 *   (a double click, two tabs) cannot leave two defaults.
 * - Checks come before writes, so a refused request changes nothing.
 */
@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<Address[]> {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  create(userId: string, dto: CreateAddressDto): Promise<Address> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);

      const count = await tx.address.count({ where: { userId } });
      if (count >= MAX_ADDRESSES_PER_USER) {
        throw new ConflictException({
          error: 'ADDRESS_LIMIT_REACHED',
          message: `You can save up to ${MAX_ADDRESSES_PER_USER} addresses`,
        });
      }

      const isFirst = count === 0;
      const shipping = isFirst || dto.isDefaultShipping === true;
      const billing = isFirst || dto.isDefaultBilling === true;
      if (shipping) {
        await tx.address.updateMany({
          where: { userId, isDefaultShipping: true },
          data: { isDefaultShipping: false },
        });
      }
      if (billing) {
        await tx.address.updateMany({
          where: { userId, isDefaultBilling: true },
          data: { isDefaultBilling: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: dto.label,
          fullName: dto.fullName,
          phone: dto.phone,
          line1: dto.line1,
          line2: dto.line2,
          city: dto.city,
          region: dto.region,
          postalCode: dto.postalCode,
          country: dto.country,
          isDefaultShipping: shipping,
          isDefaultBilling: billing,
        },
      });
    });
  }

  update(userId: string, id: string, dto: UpdateAddressDto): Promise<Address> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const current = await this.findOwned(tx, userId, id);

      if (dto.isDefaultShipping === false && current.isDefaultShipping) {
        throw new FieldValidationException(
          'isDefaultShipping',
          'Make another address the default shipping address instead',
        );
      }
      if (dto.isDefaultBilling === false && current.isDefaultBilling) {
        throw new FieldValidationException(
          'isDefaultBilling',
          'Make another address the default billing address instead',
        );
      }

      if (dto.isDefaultShipping === true && !current.isDefaultShipping) {
        await tx.address.updateMany({
          where: { userId, isDefaultShipping: true, id: { not: id } },
          data: { isDefaultShipping: false },
        });
      }
      if (dto.isDefaultBilling === true && !current.isDefaultBilling) {
        await tx.address.updateMany({
          where: { userId, isDefaultBilling: true, id: { not: id } },
          data: { isDefaultBilling: false },
        });
      }

      return tx.address.update({
        where: { id },
        data: {
          label: dto.label,
          fullName: dto.fullName,
          phone: dto.phone,
          line1: dto.line1,
          line2: dto.line2,
          city: dto.city,
          region: dto.region,
          postalCode: dto.postalCode,
          country: dto.country,
          isDefaultShipping: dto.isDefaultShipping,
          isDefaultBilling: dto.isDefaultBilling,
        },
      });
    });
  }

  /**
   * A default address can only be deleted when it is the only one. Otherwise
   * the customer must pick the new default first, so a default never changes
   * by accident.
   */
  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const current = await this.findOwned(tx, userId, id);

      if (current.isDefaultShipping || current.isDefaultBilling) {
        const others = await tx.address.count({
          where: { userId, id: { not: id } },
        });
        if (others > 0) {
          throw new ConflictException({
            error: 'ADDRESS_IS_DEFAULT',
            message:
              'Make another address the default before deleting this one',
          });
        }
      }

      await tx.address.delete({ where: { id } });
    });
  }

  private async findOwned(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<Address> {
    const address = await tx.address.findFirst({ where: { id, userId } });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  /** Makes concurrent address writes of one user wait for each other. */
  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
  }
}
