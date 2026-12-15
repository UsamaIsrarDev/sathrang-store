// Fixed values for e2e tests, so a developer's local .env never changes the
// result. Values already in process.env win over the .env file.
process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = 'test-only-secret-that-is-at-least-32-chars';
// Tests never send real email, even if a local .env has a mail server. Empty
// means "not set".
process.env.MAIL_HOST = '';
// Emails are sent in the test's own process, not through a queue, so a test can
// look at them. The queue has its own test (mail-queue.int-spec.ts).
process.env.REDIS_URL = '';
process.env.DATABASE_URL =
  'postgresql://sathrang:sathrang_dev_password@localhost:5432/sathrang';
