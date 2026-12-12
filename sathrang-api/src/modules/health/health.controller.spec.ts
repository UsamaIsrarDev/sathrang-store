import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports ok with a whole-number uptime', () => {
    const result = new HealthController().check();

    expect(result.status).toBe('ok');
    expect(Number.isInteger(result.uptime)).toBe(true);
    expect(result.uptime).toBeGreaterThanOrEqual(0);
  });
});
