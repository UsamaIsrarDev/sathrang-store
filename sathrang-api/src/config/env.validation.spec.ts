import { NodeEnv, validate } from './env.validation';

describe('validate (environment variables)', () => {
  it('applies defaults when nothing is set', () => {
    const env = validate({});
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.PORT).toBe(4000);
    expect(env.CLIENT_URL).toBe('http://localhost:3000');
  });

  it('converts PORT from a string to a number', () => {
    expect(validate({ PORT: '5000' }).PORT).toBe(5000);
  });

  it('accepts a localhost CLIENT_URL', () => {
    const env = validate({ CLIENT_URL: 'http://localhost:3001' });
    expect(env.CLIENT_URL).toBe('http://localhost:3001');
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validate({ NODE_ENV: 'staging' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT outside 1-65535', () => {
    expect(() => validate({ PORT: '70000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT that is not a number', () => {
    expect(() => validate({ PORT: 'abc' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a CLIENT_URL without a protocol', () => {
    expect(() => validate({ CLIENT_URL: 'localhost:3000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('requires CLIENT_URL in production', () => {
    expect(() => validate({ NODE_ENV: 'production' })).toThrow(
      /CLIENT_URL must be set in production/,
    );
  });

  it('accepts production when CLIENT_URL is set', () => {
    const env = validate({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://shop.example.com',
    });
    expect(env.NODE_ENV).toBe(NodeEnv.Production);
  });
});