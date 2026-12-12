import { Controller, Get, HttpStatus } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { RawResponse } from '../../common/decorators/raw-response.decorator';
import { RawResponseException } from '../../common/exceptions/raw-response.exception';
import { HealthService, type ServiceState } from './health.service';

export interface HealthStatus {
  status: 'ok' | 'error';
  db: ServiceState;
  uptime: number;
}

// Uptime monitors read this endpoint, so it keeps its own body instead of the
// standard `{ data }` and error shapes.
// Monitors poll this endpoint often, so it is not rate limited.
@Public()
@SkipThrottle()
@RawResponse()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /**
   * 200 when everything works. 503 with the same body shape when the database
   * is down, so uptime monitors that only look at the status code raise an alert.
   */
  @Get()
  async check(): Promise<HealthStatus> {
    const db = await this.health.checkDatabase();
    const result: HealthStatus = {
      status: db === 'up' ? 'ok' : 'error',
      db,
      uptime: Math.floor(process.uptime()),
    };

    if (db === 'down') {
      throw new RawResponseException(result, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return result;
  }
}
