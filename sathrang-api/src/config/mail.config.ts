import { registerAs } from '@nestjs/config';
import { validate } from './env.validation';

/**
 * Typed view of the outgoing email settings.
 * Read it with `configService.getOrThrow<MailConfig>('mail')`.
 */
export interface MailConfig {
  /** Without a host no email is sent; the message is only logged. */
  host?: string;
  port: number;
  /** TLS from the first byte. Only port 465 does that. */
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

export const mailConfig = registerAs('mail', (): MailConfig => {
  const env = validate(process.env);
  return {
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    secure: env.MAIL_PORT === 465,
    user: env.MAIL_USER,
    password: env.MAIL_PASSWORD,
    from: env.MAIL_FROM,
  };
});
