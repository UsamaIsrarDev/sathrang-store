import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailQueueService } from '../mail/mail-queue.service';
import { OrdersService } from '../orders/orders.service';
import {
  PaymentGateway,
  type EventSummary,
  type NewPayment,
  type PaymentEvent,
} from './payment-gateway';
import { decide } from './payment-rules';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
    private readonly orders: OrdersService,
    private readonly mailQueue: MailQueueService,
  ) {}

  /**
   * Asked before an order is made, so a shop without payments set up refuses
   * the order instead of taking stock for something nobody can pay.
   */
  assertAvailable(): void {
    if (!this.gateway.canCharge()) {
      throw new ServiceUnavailableException({
        error: 'PAYMENTS_UNAVAILABLE',
        message: 'Payments are not available right now',
      });
    }
  }

  /**
   * Starts the payment of an order that is saved and waiting. On success the
   * provider's id is saved on the payment and the browser gets what it needs
   * to pay. When the provider fails, the error goes up and the caller cancels
   * the order.
   */
  async start(payment: NewPayment): Promise<{ clientSecret: string }> {
    const { ref, clientSecret } = await this.gateway.start(payment);
    try {
      await this.prisma.payment.update({
        where: { id: payment.paymentId },
        data: { providerRef: ref },
      });
    } catch (error) {
      // Without the id saved, the webhook could never find this payment.
      await this.gateway.cancel(ref);
      throw error;
    }
    return { clientSecret };
  }

  /**
   * Cancels an order that is waiting for payment, for whoever gave it up (the
   * customer, or the expiry sweep). The payment is stopped at the provider
   * first, so it can no longer be paid. If that fails because the customer is
   * paying at this very moment, the order is left alone: `payment-active`.
   * `not-waiting` means the order was already paid, cancelled or shipped.
   * `actorId` is the customer or staff member who gave it up, for the history;
   * the expiry sweep has none.
   */
  async cancelUnpaidOrder(
    orderId: string,
    note: string,
    actorId?: string,
  ): Promise<'cancelled' | 'not-waiting' | 'payment-active'> {
    // A failed attempt can still be retried by the customer, so it counts too.
    const payments = await this.prisma.payment.findMany({
      where: {
        orderId,
        status: { in: ['PENDING', 'FAILED'] },
        providerRef: { not: null },
      },
      select: { providerRef: true },
    });
    for (const { providerRef } of payments) {
      if (providerRef && !(await this.gateway.cancel(providerRef))) {
        return 'payment-active';
      }
    }
    const released = await this.orders.releaseUnpaid(orderId, note, actorId);
    return released ? 'cancelled' : 'not-waiting';
  }

  /**
   * Refunds the whole payment of an order, for staff. Stripe is asked first
   * (and not inside a transaction, like starting a payment); only when it
   * agrees is the payment saved as refunded, and the order too when it is one
   * that a refund ends (a cancelled order stays cancelled). If saving fails
   * after Stripe agreed, the `charge.refunded` webhook finishes the same
   * change, and asking again is safe: Stripe gets the same key.
   */
  async refundOrder(
    orderId: string,
    note: string,
    actorId: string,
  ): Promise<void> {
    const captured = await this.prisma.payment.findMany({
      where: { orderId, status: 'CAPTURED', providerRef: { not: null } },
      select: { id: true, providerRef: true },
    });
    for (const { id, providerRef } of captured) {
      await this.gateway.refund(providerRef!, `refund-${id}`);
    }

    await this.prisma.$transaction(async (tx) => {
      const order = await this.orders.lock(tx, orderId);
      if (!order) return;
      let orderMarked = false;
      const payments = await tx.payment.findMany({
        where: { orderId, status: 'CAPTURED' },
      });
      for (const payment of payments) {
        const outcome = decide({ kind: 'refunded' }, payment, order.status);
        if (outcome.action !== 'refund') continue;
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'REFUNDED' },
        });
        if (orderMarked) continue;
        orderMarked = true;
        if (outcome.orderRefundable) {
          await this.orders.markRefunded(tx, orderId, note, actorId);
        } else if (order.status === 'CANCELLED') {
          await this.orders.recordRefundOnCancelled(tx, orderId, note, actorId);
        }
      }
      this.logger.log(`Order ${order.number} refunded by staff ${actorId}`);
    });
  }

  /** Stops a payment that was started but will not be completed. */
  cancel(ref: string): Promise<boolean> {
    return this.gateway.cancel(ref);
  }

  /**
   * Handles a webhook. The signature is checked first (`400` when it is not
   * valid, nothing changes), then the event is applied. A valid event is always
   * accepted, also when it has been handled before: the answer must be `200`,
   * or the provider keeps sending it.
   */
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<void> {
    const { event, summary } = this.gateway.verify(rawBody, signature);
    if (event.kind === 'ignored') return;
    await this.apply(event, summary);
  }

  private async apply(
    event: Exclude<PaymentEvent, { kind: 'ignored' }>,
    summary: EventSummary,
  ): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: {
        provider_providerRef: { provider: 'STRIPE', providerRef: event.ref },
      },
      select: { orderId: true },
    });
    if (!payment) {
      // Not ours (another product on the same Stripe account), or a payment
      // whose start failed. Nothing to do.
      this.logger.warn(`Event ${event.eventId}: no payment for ${event.ref}`);
      return;
    }

    // Set inside the transaction, used after it: the email is asked for only
    // once the payment is saved, so it never describes a change that was
    // rolled back.
    let paidOrderId: string | null = null;

    await this.prisma.$transaction(async (tx) => {
      // The order lock makes two deliveries of one event, or a payment and a
      // cancellation, take turns. The state is read after it, not before.
      const order = await this.orders.lock(tx, payment.orderId);
      const current = await tx.payment.findFirst({
        where: { orderId: payment.orderId, providerRef: event.ref },
      });
      if (!order || !current) return;

      const outcome = decide(event, current, order.status);
      const data: Prisma.PaymentUpdateInput = {
        rawEvent: summary as Prisma.InputJsonObject,
      };

      switch (outcome.action) {
        case 'capture':
          await tx.payment.update({
            where: { id: current.id },
            data: { ...data, status: 'CAPTURED' },
          });
          await this.orders.markPaid(tx, order.id);
          paidOrderId = order.id;
          this.logger.log(`Order ${order.number} paid`);
          break;
        case 'capture-cancelled':
          await tx.payment.update({
            where: { id: current.id },
            data: { ...data, status: 'CAPTURED' },
          });
          this.logger.error(
            `Order ${order.number} was paid after it was cancelled: refund it in Stripe (${event.ref})`,
          );
          break;
        case 'fail':
          // The customer may try another card on the same payment, so the
          // order keeps waiting. Only the payment shows the failed attempt.
          await tx.payment.update({
            where: { id: current.id },
            data: { ...data, status: 'FAILED' },
          });
          break;
        case 'refund':
          await tx.payment.update({
            where: { id: current.id },
            data: { ...data, status: 'REFUNDED' },
          });
          if (outcome.orderRefundable) {
            await this.orders.markRefunded(tx, order.id);
          } else if (order.status === 'CANCELLED') {
            await this.orders.recordRefundOnCancelled(
              tx,
              order.id,
              'Payment refunded',
            );
          }
          break;
        case 'mismatch':
          this.logger.error(
            `Order ${order.number}: Stripe reports a different amount or currency for ${event.ref}. The order was not marked paid`,
          );
          await tx.payment.update({ where: { id: current.id }, data });
          break;
        case 'none':
          this.logger.log(
            `Event ${event.eventId} ignored for order ${order.number}: ${outcome.reason}`,
          );
          break;
      }
    });

    if (paidOrderId) {
      await this.mailQueue.enqueue({
        type: 'order-paid',
        orderId: paidOrderId,
      });
    }
  }
}
