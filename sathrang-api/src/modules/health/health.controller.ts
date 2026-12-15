import { Controller, Get, HttpStatus } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { RawResponse } from '../../common/decorators/raw-response.decorator';
import { RawResponseException } from '../../common/exceptions/raw-response.exception';
import {
  HealthService,
  type OptionalServiceState,
  type ServiceState,
} from './health.service';

export interface HealthStatus {
  /** `degraded`: the database works but Redis does not (emails are delayed). */
  status: 'ok' | 'degraded' | 'error';
  db: ServiceState;
  /** `disabled` when `REDIS_URL` is not set (development and tests). */
  redis: OptionalServiceState;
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
   * 200 `ok` when everything works. 503 `error` when the database is down, so
   * uptime monitors that only look at the status code raise an alert. 200
   * `degraded` when only Redis is down: orders and payments still work and the
   * emails wait for Redis, so the API must stay in a load balancer's rotation.
   * Alert on `redis: "down"` in the body.
   */
  @Get()
  async check(): Promise<HealthStatus> {
    const [db, redis] = await Promise.all([
      this.health.checkDatabase(),
      this.health.checkRedis(),
    ]);
    const status =
      db === 'down' ? 'error' : redis === 'down' ? 'degraded' : 'ok';
    const result: HealthStatus = {
      status,
      db,
      redis,
      uptime: Math.floor(process.uptime()),
    };

    if (status === 'error') {
      throw new RawResponseException(result, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return result;
  }
}
