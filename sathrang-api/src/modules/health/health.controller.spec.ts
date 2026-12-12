import { RawResponseException } from '../../common/exceptions/raw-response.exception';
import { HealthController } from './health.controller';
import type { HealthService, ServiceState } from './health.service';

function createController(db: ServiceState) {
  const health = {
    checkDatabase: jest.fn().mockResolvedValue(db),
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
});
