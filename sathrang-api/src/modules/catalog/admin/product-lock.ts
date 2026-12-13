import { NotFoundException } from '@nestjs/common';
import type { Prisma, ProductStatus } from '../../../generated/prisma/client';

/**
 * Locks one product row until the transaction ends and returns its status.
 * Publishing a product and switching off its last active variant both read the
 * variants and then write. Without the lock they could run side by side, and a
 * published product would end up with nothing to buy.
 */
export async function lockProduct(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<ProductStatus> {
  const rows = await tx.$queryRaw<{ status: ProductStatus }[]>`
    SELECT "status" FROM "Product" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const [row] = rows;
  if (!row) {
    throw new NotFoundException('Product not found');
  }
  return row.status;
}
