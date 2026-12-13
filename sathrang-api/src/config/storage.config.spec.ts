import { storageConfig } from './storage.config';

describe('storageConfig', () => {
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
    return storageConfig();
  }

  it('has no bucket and no public address by default', () => {
    expect(load()).toEqual({
      bucket: undefined,
      region: 'us-east-1',
      endpoint: undefined,
      forcePathStyle: false,
      accessKeyId: undefined,
      secretAccessKey: undefined,
      publicBaseUrl: undefined,
    });
  });

  it('serves images from the bucket address on AWS', () => {
    const config = load({ S3_BUCKET: 'shop-media', S3_REGION: 'eu-central-1' });
    expect(config.publicBaseUrl).toBe(
      'https://shop-media.s3.eu-central-1.amazonaws.com',
    );
    expect(config.forcePathStyle).toBe(false);
  });

  it('prefers the public URL (a CDN) and drops its trailing slash', () => {
    expect(
      load({
        S3_BUCKET: 'shop-media',
        S3_PUBLIC_URL: 'https://cdn.example.com/',
      }).publicBaseUrl,
    ).toBe('https://cdn.example.com');
  });

  it('uses path-style addresses for an S3-compatible endpoint', () => {
    const config = load({
      S3_BUCKET: 'shop-media',
      S3_ENDPOINT: 'http://localhost:9000/',
    });
    expect(config.forcePathStyle).toBe(true);
    expect(config.publicBaseUrl).toBe('http://localhost:9000/shop-media');
  });

  it('passes the credentials through', () => {
    const config = load({
      S3_BUCKET: 'shop-media',
      S3_ACCESS_KEY_ID: 'AKIA123',
      S3_SECRET_ACCESS_KEY: 'secret',
    });
    expect(config.accessKeyId).toBe('AKIA123');
    expect(config.secretAccessKey).toBe('secret');
  });
});
