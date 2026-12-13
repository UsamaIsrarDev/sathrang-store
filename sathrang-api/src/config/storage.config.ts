import { registerAs } from '@nestjs/config';
import { validate } from './env.validation';

/**
 * Typed view of the image storage settings (AWS S3 or an S3-compatible service).
 * Read it with `configService.getOrThrow<StorageConfig>('storage')`.
 */
export interface StorageConfig {
  /** Without a bucket nothing can be uploaded (the API answers 503). */
  bucket?: string;
  region: string;
  /** Only for an S3-compatible service such as MinIO or Cloudflare R2. */
  endpoint?: string;
  /** Such services need `host/bucket` addresses instead of `bucket.host`. */
  forcePathStyle: boolean;
  /** Both or neither. Without them the AWS default credentials are used. */
  accessKeyId?: string;
  secretAccessKey?: string;
  /** Where browsers load images from, without a trailing slash. */
  publicBaseUrl?: string;
}

function publicBaseUrl(
  bucket: string | undefined,
  region: string,
  endpoint: string | undefined,
  publicUrl: string | undefined,
): string | undefined {
  if (!bucket) return undefined;
  if (publicUrl) return publicUrl.replace(/\/+$/, '');
  if (endpoint) return `${endpoint.replace(/\/+$/, '')}/${bucket}`;
  return `https://${bucket}.s3.${region}.amazonaws.com`;
}

export const storageConfig = registerAs('storage', (): StorageConfig => {
  const env = validate(process.env);
  return {
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: Boolean(env.S3_ENDPOINT),
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    publicBaseUrl: publicBaseUrl(
      env.S3_BUCKET,
      env.S3_REGION,
      env.S3_ENDPOINT,
      env.S3_PUBLIC_URL,
    ),
  };
});
