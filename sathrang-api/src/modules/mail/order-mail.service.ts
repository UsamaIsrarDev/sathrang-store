import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { AddressSnapshot } from '../checkout/order-rules';
import type { MailJob } from './mail-jobs';
import { MailService } from './mail.service';
import { buildOrderMail, shouldSend } from './order-mail';

/**
 * Writes and sends one order email. It reads the order when it runs, so a
 * retry shows the newest tracking details, and it skips an email that no
 * longer fits the order (see `shouldSend`).
 */
@Injectable()
export class OrderMailService {
  private readonly logger = new Logger(OrderMailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async process(job: MailJob): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: job.orderId },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!order) {
      this.logger.warn(`${job.type}: order ${job.orderId} no longer exists`);
      return;
    }
    if (!shouldSend(job.type, order.status)) {
      this.logger.log(
        `${job.type} skipped for order ${order.number}: it is ${order.status}`,
      );
      return;
    }
    const { subject, text } = buildOrderMail(job.type, {
      ...order,
      shippingAddress: order.shippingAddress as unknown as AddressSnapshot,
    });
    await this.mail.send({ to: order.email, subject, text });
  }
}
