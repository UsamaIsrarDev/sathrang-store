import { RawResponseException } from '../../common/exceptions/raw-response.exception';
import { HealthController } from './health.controller';
import type {
  HealthService,
  OptionalServiceState,
  ServiceState,
} from './health.service';

function createController(
  db: ServiceState,
  redis: OptionalServiceState = 'disabled',
) {
  const health = {
    checkDatabase: jest.fn().mockResolvedValue(db),
    checkRedis: jest.fn().mockResolvedValue(redis),
  } as unknown as HealthService;
  return new HealthController(health);
}

describe('HealthController', () => {
  it('reports ok with the database up and a whole-number uptime', async () => {
    const result = await createController('up').check();

    expect(result.status).toBe('ok');
    expect(result.db).toBe('up');
    expect(Number.isInteger(result.uptime)).toBe(true);
    expect(result.uptime).toBeGreaterThanOrEqual(0);
  });

  it('reports ok with Redis up', async () => {
    const result = await createController('up', 'up').check();

    expect(result).toMatchObject({ status: 'ok', db: 'up', redis: 'up' });
  });

  it('reports ok with Redis disabled', async () => {
    const result = await createController('up', 'disabled').check();

    expect(result).toMatchObject({ status: 'ok', redis: 'disabled' });
  });

  it('reports degraded, still 200, when only Redis is down', async () => {
    const result = await createController('up', 'down').check();

    expect(result).toMatchObject({
      status: 'degraded',
      db: 'up',
      redis: 'down',
    });
  });

  it('answers 503 with db down when the database is unreachable', async () => {
    const error = await createController('down')
      .check()
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(RawResponseException);
    const exception = error as RawResponseException;
    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toMatchObject({
      status: 'error',
      db: 'down',
    });
  });

  it('answers 503 and still names Redis when both are down', async () => {
    const error = await createController('down', 'down')
      .check()
      .catch((e: unknown) => e);

    const exception = error as RawResponseException;
    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toMatchObject({
      status: 'error',
      db: 'down',
      redis: 'down',
    });
  });
});
