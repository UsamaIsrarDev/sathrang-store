import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import type { OrderStatus, Prisma } from '../../generated/prisma/client';

export interface OrderFilters {
  status?: OrderStatus;
  /** `YYYY-MM-DD`, UTC, the whole day included. */
  from?: string;
  to?: string;
  /** An order number, or part of an email address. */
  search?: string;
}

const DAY_MS = 86_400_000;

/**
 * The `where` of the admin order list. Dates are whole UTC days: `from` starts
 * at midnight, and `to` includes its own day (the order placed at 23:59 on the
 * last day is in).
 */
export function buildOrderWhere({
  status,
  from,
  to,
  search,
}: OrderFilters): Prisma.OrderWhereInput {
  if (from && to && from > to) {
    throw new FieldValidationException('from', 'from must not be after to');
  }
  const where: Prisma.OrderWhereInput = {};
  if (status) where.status = status;

  if (from || to) {
    where.placedAt = {
      ...(from && { gte: new Date(`${from}T00:00:00.000Z`) }),
      ...(to && {
        lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY_MS),
      }),
    };
  }

  const term = search?.trim().replace(/^#/, '');
  if (term) {
    const or: Prisma.OrderWhereInput[] = [
      { email: { contains: term, mode: 'insensitive' } },
    ];
    // Up to 9 digits always fits the 32-bit order number.
    if (/^\d{1,9}$/.test(term)) or.push({ number: Number(term) });
    where.OR = or;
  }
  return where;
}
