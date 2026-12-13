import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { StorageConfig } from '../../config/storage.config';
import { IMAGE_KEY_PATTERN, type ImageType } from './image-rules';
import { ObjectStorage } from './object-storage';

/** The only part of the S3 client that is used, so a test can replace it. */
export interface S3Sender {
  send(command: PutObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

// Every key holds a new random name and is never overwritten, so browsers and
// a CDN may keep the file for a year.
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

export class S3ObjectStorage extends ObjectStorage {
  private readonly logger = new Logger(S3ObjectStorage.name);

  constructor(
    private readonly config: StorageConfig,
    private readonly client: S3Sender = createClient(config),
  ) {
    super();
  }

  async put(key: string, body: Buffer, contentType: ImageType): Promise<void> {
    const bucket = this.requireBucket();
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
          CacheControl: CACHE_CONTROL,
        }),
      );
    } catch (error) {
      // The details (bucket, account, credentials) stay in the log.
      this.logger.error(`Could not store ${key}: ${describe(error)}`);
      throw new BadGatewayException('The image could not be stored');
    }
  }

  async remove(key: string): Promise<void> {
    const bucket = this.requireBucket();
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: bucket, Key: key }),
      );
    } catch (error) {
      this.logger.error(`Could not delete ${key}: ${describe(error)}`);
      throw new BadGatewayException('The image could not be deleted');
    }
  }

  urlFor(key: string): string {
    return `${this.requireBase()}/${key}`;
  }

  keyFor(url: string): string | null {
    const base = this.config.publicBaseUrl;
    if (!base || !url.startsWith(`${base}/`)) return null;
    const key = url.slice(base.length + 1);
    return IMAGE_KEY_PATTERN.test(key) ? key : null;
  }

  private requireBucket(): string {
    if (!this.config.bucket) throw notConfigured();
    return this.config.bucket;
  }

  private requireBase(): string {
    if (!this.config.publicBaseUrl) throw notConfigured();
    return this.config.publicBaseUrl;
  }
}

function notConfigured(): ServiceUnavailableException {
  return new ServiceUnavailableException('Image storage is not configured');
}

function describe(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : 'unknown error';
}

function createClient(config: StorageConfig): S3Client {
  const { accessKeyId, secretAccessKey } = config;
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    ...(accessKeyId && secretAccessKey
      ? { credentials: { accessKeyId, secretAccessKey } }
      : {}),
  });
}
