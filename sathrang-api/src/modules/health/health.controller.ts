import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthService, type ServiceState } from './health.service';

export interface HealthStatus {
  status: 'ok' | 'error';
  db: ServiceState;
  uptime: number;
}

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
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
