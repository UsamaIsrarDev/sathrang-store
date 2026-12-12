import { NodeEnv, validate } from './env.validation';

// A valid base. Each test adds or changes only what it wants to check.
const DATABASE_URL =
  'postgresql://sathrang:sathrang_dev_password@localhost:5432/sathrang';
const base = { DATABASE_URL };

describe('validate (environment variables)', () => {
  it('applies defaults when nothing is set', () => {
    const env = validate({ ...base });
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.PORT).toBe(4000);
    expect(env.CLIENT_URL).toBe('http://localhost:3000');
  });

  it('converts PORT from a string to a number', () => {
    expect(validate({ ...base, PORT: '5000' }).PORT).toBe(5000);
  });

  it('accepts a localhost CLIENT_URL', () => {
    const env = validate({ ...base, CLIENT_URL: 'http://localhost:3001' });
    expect(env.CLIENT_URL).toBe('http://localhost:3001');
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validate({ ...base, NODE_ENV: 'staging' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT outside 1-65535', () => {
    expect(() => validate({ ...base, PORT: '70000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a PORT that is not a number', () => {
    expect(() => validate({ ...base, PORT: 'abc' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a CLIENT_URL without a protocol', () => {
    expect(() => validate({ ...base, CLIENT_URL: 'localhost:3000' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('requires CLIENT_URL in production', () => {
    expect(() => validate({ ...base, NODE_ENV: 'production' })).toThrow(
      /CLIENT_URL must be set in production/,
    );
  });

  it('accepts production when CLIENT_URL is set', () => {
    const env = validate({
      ...base,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://shop.example.com',
    });
    expect(env.NODE_ENV).toBe(NodeEnv.Production);
  });

  it('keeps the DATABASE_URL it is given', () => {
    expect(validate({ ...base }).DATABASE_URL).toBe(DATABASE_URL);
  });

  it('requires DATABASE_URL', () => {
    expect(() => validate({})).toThrow(/DATABASE_URL must be a PostgreSQL/);
  });

  it('rejects an empty DATABASE_URL', () => {
    expect(() => validate({ DATABASE_URL: '' })).toThrow(
      /DATABASE_URL must be a PostgreSQL/,
    );
  });

  it('rejects a DATABASE_URL that is not PostgreSQL', () => {
    expect(() =>
      validate({ DATABASE_URL: 'mysql://u:p@localhost/db' }),
    ).toThrow(/DATABASE_URL must be a PostgreSQL/);
  });

  it('does not print the DATABASE_URL value in the error', () => {
    let message = '';
    try {
      validate({ DATABASE_URL: 'mysql://user:secret-pass@localhost/db' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('DATABASE_URL must be a PostgreSQL');
    expect(message).not.toContain('secret-pass');
  });
});
