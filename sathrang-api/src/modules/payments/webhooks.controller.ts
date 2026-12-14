import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { RawResponse } from '../../common/decorators/raw-response.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { PaymentsService } from './payments.service';

/**
 * Called by the payment provider, not by a browser: no login, no rate limit
 * (a burst of events is normal), and the signature is the only proof of who
 * is calling.
 */
@Public()
@SkipThrottle()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('stripe')
  @HttpCode(HttpStatus.OK)
  // Stripe only looks at the status code; the answer is not the usual envelope.
  @RawResponse()
  async stripe(
    // The signature is over the exact bytes Stripe sent, not over parsed JSON.
    // The app is created with `rawBody: true` to keep them.
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    await this.payments.handleWebhook(req.rawBody, signature);
    return { received: true };
  }
}
