import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { TrackOrderQueryDto } from './dto/track-order-query.dto';
import { toTracking, type TrackedOrder } from './order-view';

/** Looks an order up by its number and the email it was placed with. */
@Injectable()
export class OrderTrackingService {
  constructor(private readonly prisma: PrismaService) {}

  async track({ number, email }: TrackOrderQueryDto): Promise<TrackedOrder> {
    const order = await this.prisma.order.findFirst({
      // Both must match. Order numbers are sequential, so the email is what
      // keeps a stranger from reading other people's orders.
      where: { number, email },
      include: {
        items: {
          select: { productTitle: true, variantTitle: true, quantity: true },
          orderBy: { productTitle: 'asc' },
        },
        statusHistory: {
          select: { status: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    // A wrong email and a number that does not exist look exactly the same.
    if (!order) throw new NotFoundException('Order not found');
    return toTracking(order);
  }
}
