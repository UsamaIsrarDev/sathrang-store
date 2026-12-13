import { ServiceUnavailableException } from '@nestjs/common';
import {
  IMAGE_KEY_PATTERN,
  type ImageType,
} from '../../src/modules/media/image-rules';
import { ObjectStorage } from '../../src/modules/media/object-storage';

export const FAKE_CDN = 'https://cdn.test';

/** An ObjectStorage that keeps the files in memory, for tests. */
export class InMemoryStorage extends ObjectStorage {
  readonly files = new Map<string, { body: Buffer; contentType: ImageType }>();
  readonly removed: string[] = [];
  /** Set to make the next calls fail like an S3 outage. */
  failing = false;

  put(key: string, body: Buffer, contentType: ImageType): Promise<void> {
    if (this.failing) return Promise.reject(new ServiceUnavailableException());
    this.files.set(key, { body, contentType });
    return Promise.resolve();
  }

  remove(key: string): Promise<void> {
    if (this.failing) return Promise.reject(new ServiceUnavailableException());
    this.files.delete(key);
    this.removed.push(key);
    return Promise.resolve();
  }

  urlFor(key: string): string {
    return `${FAKE_CDN}/${key}`;
  }

  keyFor(url: string): string | null {
    if (!url.startsWith(`${FAKE_CDN}/`)) return null;
    const key = url.slice(FAKE_CDN.length + 1);
    return IMAGE_KEY_PATTERN.test(key) ? key : null;
  }
}
