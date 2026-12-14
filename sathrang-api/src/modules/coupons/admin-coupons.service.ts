import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Paginated } from '../../common/pagination';
import type { Coupon } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { toCatalogError } from '../catalog/admin/catalog-errors';
import { assertCouponTerms } from './coupon-rules';
import type { CreateCouponDto } from './dto/create-coupon.dto';
import type { ListCouponsQueryDto } from './dto/list-coupons-query.dto';
import type { UpdateCouponDto } from './dto/update-coupon.dto';

const TAKEN = 'A coupon with this code already exists';
const notFound = () => new NotFoundException('Coupon not found');

/** `undefined` keeps the stored value, `null` clears it. */
function toDate(value: string | null | undefined): Date | null | undefined {
  return typeof value === 'string' ? new Date(value) : value;
}

@Injectable()
export class AdminCouponsService {
  constructor(private readonly prisma: PrismaService) {}

  /** All coupons, newest first, inactive and expired ones included. */
  async list(query: ListCouponsQueryDto): Promise<Paginated<Coupon>> {
    const { page, limit, search } = query;
    const where = search
      ? { code: { contains: search.trim().toUpperCase() } }
      : {};

    const [coupons, total] = await Promise.all([
      this.prisma.coupon.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.coupon.count({ where }),
    ]);
    return new Paginated(coupons, { page, limit, total });
  }

  async create(dto: CreateCouponDto): Promise<Coupon> {
    const startsAt = toDate(dto.startsAt) ?? null;
    const expiresAt = toDate(dto.expiresAt) ?? null;
    assertCouponTerms({
      type: dto.type,
      value: dto.value,
      startsAt,
      expiresAt,
    });

    try {
      return await this.prisma.coupon.create({
        data: Object.assign({}, dto, { startsAt, expiresAt }),
      });
    } catch (error) {
      throw toCatalogError(error, TAKEN, notFound());
    }
  }

  /**
   * The rules compare new values with stored ones, so the row is locked first.
   * Otherwise two changes could each pass and still leave an invalid coupon.
   */
  async update(id: string, dto: UpdateCouponDto): Promise<Coupon> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "Coupon" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const current = await tx.coupon.findUnique({ where: { id } });
      if (!current) {
        throw notFound();
      }

      const startsAt = toDate(dto.startsAt);
      const expiresAt = toDate(dto.expiresAt);
      assertCouponTerms({
        type: current.type,
        value: dto.value ?? current.value,
        startsAt: startsAt === undefined ? current.startsAt : startsAt,
        expiresAt: expiresAt === undefined ? current.expiresAt : expiresAt,
      });

      return tx.coupon.update({
        where: { id },
        data: Object.assign({}, dto, { startsAt, expiresAt }),
      });
    });
  }

  /** A used coupon is part of the order history: deactivate it instead. */
  async remove(id: string): Promise<void> {
    // One statement, so an order cannot use the coupon between check and delete.
    const { count } = await this.prisma.coupon.deleteMany({
      where: { id, usedCount: 0 },
    });
    if (count > 0) return;

    if (await this.prisma.coupon.count({ where: { id } })) {
      throw new ConflictException(
        'The coupon has been used. Deactivate it instead',
      );
    }
    throw notFound();
  }
}
