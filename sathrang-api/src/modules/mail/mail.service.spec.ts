import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { MailConfig } from '../../config/mail.config';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const createTransportMock = createTransport as unknown as jest.Mock;

const mail = {
  to: 'anna@example.com',
  firstName: 'Anna',
  resetUrl: 'http://localhost:3000/reset-password?token=secret-token',
  expiresInMinutes: 60,
};

function serviceWith(config: Partial<MailConfig>): MailService {
  const full: MailConfig = {
    port: 587,
    secure: false,
    from: 'Sathrang <no-reply@example.com>',
    ...config,
  };
  return new MailService({
    getOrThrow: () => full,
  } as unknown as ConfigService);
}

describe('MailService', () => {
  const sendMail = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    createTransportMock.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({});
  });

  describe('with a mail server', () => {
    const smtp = {
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'mailer',
      password: 'mail-password',
    };

    it('connects with the configured settings and time limits', () => {
      serviceWith(smtp);

      expect(createTransportMock).toHaveBeenCalledWith(
        expect.objectContaining({
          host: 'smtp.example.com',
          port: 465,
          secure: true,
          auth: { user: 'mailer', pass: 'mail-password' },
          connectionTimeout: expect.any(Number),
          socketTimeout: expect.any(Number),
        }),
      );
    });

    it('sends without login details when none are configured', () => {
      serviceWith({ host: 'localhost', port: 1025 });

      expect(createTransportMock.mock.calls[0][0].auth).toBeUndefined();
    });

    it('sends the reset email as plain text from the configured sender', async () => {
      await serviceWith(smtp).sendPasswordReset(mail);

      expect(sendMail).toHaveBeenCalledTimes(1);
      const sent = sendMail.mock.calls[0][0];
      expect(sent).toMatchObject({
        from: 'Sathrang <no-reply@example.com>',
        to: 'anna@example.com',
        subject: 'Reset your Sathrang password',
      });
      expect(sent.html).toBeUndefined();
      expect(sent.text).toContain('Hello Anna,');
      expect(sent.text).toContain(mail.resetUrl);
      expect(sent.text).toContain('expires in 60 minutes');
    });

    it('lets a send failure reach the caller', async () => {
      sendMail.mockRejectedValue(new Error('SMTP down'));

      await expect(serviceWith(smtp).sendPasswordReset(mail)).rejects.toThrow(
        'SMTP down',
      );
    });
  });

  describe('without MAIL_HOST', () => {
    it('opens no connection and writes the message to the log', async () => {
      const log = jest
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => undefined);

      await serviceWith({}).sendPasswordReset(mail);

      expect(createTransportMock).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledTimes(1);
      const text = String(log.mock.calls[0][0]);
      expect(text).toContain('MAIL_HOST is not set');
      expect(text).toContain(mail.resetUrl);
    });
  });
});
