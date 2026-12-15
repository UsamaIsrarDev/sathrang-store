import { ordersConfig } from './orders.config';

describe('ordersConfig', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  function load(values: Record<string, string> = {}) {
    process.env = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: 'test-only-secret-that-is-at-least-32-chars',
      ...values,
    };
    return ordersConfig();
  }

  it('lets an order wait 30 minutes by default', () => {
    expect(load()).toEqual({ expiryMinutes: 30 });
  });

  it('reads ORDER_EXPIRY_MINUTES', () => {
    expect(load({ ORDER_EXPIRY_MINUTES: '45' })).toEqual({
      expiryMinutes: 45,
    });
  });

  it('refuses a wait that is too short or too long', () => {
    expect(() => load({ ORDER_EXPIRY_MINUTES: '1' })).toThrow(
      /Invalid environment variables/,
    );
    expect(() => load({ ORDER_EXPIRY_MINUTES: '5000' })).toThrow(
      /Invalid environment variables/,
    );
  });
});
