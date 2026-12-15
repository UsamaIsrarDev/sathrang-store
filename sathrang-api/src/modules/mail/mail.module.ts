import { Module } from '@nestjs/common';
import { MailQueueService } from './mail-queue.service';
import { MailService } from './mail.service';
import { OrderMailService } from './order-mail.service';

@Module({
  providers: [MailService, OrderMailService, MailQueueService],
  exports: [MailService, MailQueueService],
})
export class MailModule {}
