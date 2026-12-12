// Fixed values for e2e tests, so a developer's local .env never changes the
// result. Values already in process.env win over the .env file.
process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = 'test-only-secret-that-is-at-least-32-chars';
process.env.DATABASE_URL =
  'postgresql://sathrang:sathrang_dev_password@localhost:5432/sathrang';
