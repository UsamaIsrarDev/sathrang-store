import { redisConnection } from './redis-connection';

describe('redisConnection', () => {
  it('reads host and port, with 6379 as the default port', () => {
    expect(redisConnection('redis://localhost:6380')).toEqual({
      host: 'localhost',
      port: 6380,
    });
    expect(redisConnection('redis://cache.internal')).toEqual({
      host: 'cache.internal',
      port: 6379,
    });
  });

  it('reads the login and decodes it', () => {
    expect(redisConnection('redis://mailer:p%40ss%3A1@cache:6379')).toEqual({
      host: 'cache',
      port: 6379,
      username: 'mailer',
      password: 'p@ss:1',
    });
  });

  it('reads a password without a user name', () => {
    expect(redisConnection('redis://:secret@cache:6379')).toEqual({
      host: 'cache',
      port: 6379,
      password: 'secret',
    });
  });

  it('reads the database number', () => {
    expect(redisConnection('redis://localhost:6379/15').db).toBe(15);
    expect(redisConnection('redis://localhost:6379/0').db).toBeUndefined();
  });

  it('turns TLS on for rediss://', () => {
    expect(redisConnection('rediss://cache:6380').tls).toEqual({});
    expect(redisConnection('redis://cache:6380').tls).toBeUndefined();
  });
});
