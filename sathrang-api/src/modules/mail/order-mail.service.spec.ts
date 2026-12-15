import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { MailService } from './mail.service';
import { OrderMailService } from './order-mail.service';

const row = {
  id: 'o1',
  number: 1042,
  email: 'anna@example.com',
  status: 'PAID',
  currency: 'EUR',
  subtotalCents: 2000,
  discountCents: 0,
  shippingCents: 500,
  taxCents: 0,
  totalCents: 2500,
  shippingAddress: {
    fullName: 'Anna Owner',
    phone: null,
    line1: '1 Main Street',
    line2: null,
    city: 'Berlin',
    region: null,
    postalCode: '10115',
    country: 'DE',
  },
  carrier: 'DHL',
  trackingNumber: 'JD01',
  items: [
    {
      productTitle: 'Cedar soap',
      variantTitle: '50 g',
      unitPriceCents: 1000,
      quantity: 2,
      totalCents: 2000,
    },
  ],
};

describe('OrderMailService', () => {
  const prisma = { order: { findUnique: jest.fn() } };
  const mail = { send: jest.fn() };
  let service: OrderMailService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    mail.send.mockResolvedValue(undefined);
    service = new OrderMailService(
      prisma as unknown as PrismaService,
      mail as unknown as MailService,
    );
  });

  it('sends the email to the address on the order', async () => {
    prisma.order.findUnique.mockResolvedValue(row);
    await service.process({ type: 'order-paid', orderId: 'o1' });
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(mail.send).toHaveBeenCalledWith({
      to: 'anna@example.com',
      subject: 'Your Sathrang order #1042 is confirmed',
      text: expect.stringContaining('Total: €25.00') as string,
    });
  });

  it('reads the order when it runs, so a retry shows the newest tracking', async () => {
    prisma.order.findUnique.mockResolvedValue({
      ...row,
      status: 'SHIPPED',
      trackingNumber: 'JD02',
    });
    await service.process({
      type: 'tracking-corrected',
      orderId: 'o1',
      changeId: 'c1',
    });
    expect(mail.send.mock.calls[0][0].text).toContain('JD02');
  });

  it('skips an email that no longer fits the order', async () => {
    prisma.order.findUnique.mockResolvedValue({ ...row, status: 'CANCELLED' });
    await service.process({ type: 'order-paid', orderId: 'o1' });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('does nothing for an order that is gone', async () => {
    prisma.order.findUnique.mockResolvedValue(null);
    await service.process({ type: 'order-shipped', orderId: 'o1' });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('lets a mail error go up, so the queue tries again', async () => {
    prisma.order.findUnique.mockResolvedValue(row);
    mail.send.mockRejectedValue(new Error('SMTP down'));
    await expect(
      service.process({ type: 'order-paid', orderId: 'o1' }),
    ).rejects.toThrow('SMTP down');
  });
});
