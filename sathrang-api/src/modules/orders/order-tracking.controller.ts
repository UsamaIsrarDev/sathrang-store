import { Controller, Get, Header, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { TrackOrderQueryDto } from './dto/track-order-query.dto';
import { OrderTrackingService } from './order-tracking.service';
import type { TrackedOrder } from './order-view';

// Stricter than the general limit: every try is a guess at someone's email.
const TRACK_LIMIT = { default: { limit: 10, ttl: 60_000 } };

/** For a visitor who bought without an account, or who is not logged in. */
@Public()
@Controller('track-order')
export class OrderTrackingController {
  constructor(private readonly tracking: OrderTrackingService) {}

  @Throttle(TRACK_LIMIT)
  @Get()
  // The answer is about one person's order: no browser or proxy may keep it.
  @Header('Cache-Control', 'no-store')
  track(@Query() query: TrackOrderQueryDto): Promise<TrackedOrder> {
    return this.tracking.track(query);
  }
}
