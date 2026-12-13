import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { MailConfig } from '../../config/mail.config';

export interface PasswordResetMail {
  to: string;
  firstName: string;
  /** The full link, with the secret token, that the customer opens. */
  resetUrl: string;
  expiresInMinutes: number;
}

interface PlainTextMail {
  to: string;
  subject: string;
  text: string;
}

// An SMTP server that does not answer must not keep a connection open for
// minutes. Emails are sent in the background, so a short limit is fine.
const SMTP_TIMEOUT_MS = 15_000;

/**
 * Sends transactional email. Messages are plain text on purpose: nothing a
 * customer typed (such as their name) can turn into markup.
 *
 * Without `MAIL_HOST` (development) nothing leaves the machine: the message is
 * written to the log, so the reset link can be copied from the terminal.
 * Production refuses to start without `MAIL_HOST` (see `env.validation.ts`).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly from: string;
  private readonly transport: Transporter | null;

  constructor(config: ConfigService) {
    const mail = config.getOrThrow<MailConfig>('mail');
    this.from = mail.from;
    this.transport = mail.host
      ? createTransport({
          host: mail.host,
          port: mail.port,
          secure: mail.secure,
          auth:
            mail.user && mail.password
              ? { user: mail.user, pass: mail.password }
              : undefined,
          connectionTimeout: SMTP_TIMEOUT_MS,
          greetingTimeout: SMTP_TIMEOUT_MS,
          socketTimeout: SMTP_TIMEOUT_MS,
        })
      : null;
  }

  sendPasswordReset(mail: PasswordResetMail): Promise<void> {
    return this.send({
      to: mail.to,
      subject: 'Reset your Sathrang password',
      text: [
        `Hello ${mail.firstName},`,
        '',
        'Someone asked to reset the password of your Sathrang account.',
        'To choose a new password, open this link:',
        '',
        mail.resetUrl,
        '',
        `The link works once and expires in ${mail.expiresInMinutes} minutes.`,
        'If you did not ask for this, you can ignore this email. Your password stays the same.',
      ].join('\n'),
    });
  }

  private async send(message: PlainTextMail): Promise<void> {
    if (!this.transport) {
      this.logger.log(
        `MAIL_HOST is not set, so this email was not sent.\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`,
      );
      return;
    }
    await this.transport.sendMail({ from: this.from, ...message });
  }
}
