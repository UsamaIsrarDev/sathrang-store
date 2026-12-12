// Fixed values for e2e tests, so a developer's local .env never changes the
// result. Values already in process.env win over the .env file.
process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.CLIENT_URL = 'http://localhost:3000';