import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { StorageConfig } from '../../config/storage.config';
import { S3ObjectStorage, type S3Sender } from './s3-object-storage';

const KEY = 'images/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.webp';

function config(overrides: Partial<StorageConfig> = {}): StorageConfig {
  return {
    bucket: 'shop-media',
    region: 'eu-central-1',
    forcePathStyle: false,
    publicBaseUrl: 'https://cdn.example.com',
    ...overrides,
  };
}

function setup(
  overrides: Partial<StorageConfig> = {},
  send: S3Sender['send'] = () => Promise.resolve({}),
) {
  const sent: (PutObjectCommand | DeleteObjectCommand)[] = [];
  const client: S3Sender = {
    send: (command) => {
      sent.push(command);
      return send(command);
    },
  };
  return { storage: new S3ObjectStorage(config(overrides), client), sent };
}

describe('S3ObjectStorage', () => {
  beforeEach(() => {
    // Failures are logged on purpose; keep the test output clean.
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('put', () => {
    it('uploads the file with its type and a long cache time', async () => {
      const { storage, sent } = setup();
      const body = Buffer.from('image bytes');

      await storage.put(KEY, body, 'image/webp');

      expect(sent).toHaveLength(1);
      const command = sent[0] as PutObjectCommand;
      expect(command).toBeInstanceOf(PutObjectCommand);
      expect(command.input).toMatchObject({
        Bucket: 'shop-media',
        Key: KEY,
        Body: body,
        ContentType: 'image/webp',
        ContentLength: body.length,
        CacheControl: 'public, max-age=31536000, immutable',
      });
      // No ACL: new buckets refuse them, access is the bucket policy's job.
      expect(command.input).not.toHaveProperty('ACL');
    });

    it('answers 503 without a bucket, and sends nothing', async () => {
      const { storage, sent } = setup({ bucket: undefined });
      await expect(
        storage.put(KEY, Buffer.from('x'), 'image/webp'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(sent).toHaveLength(0);
    });

    it('turns an S3 failure into a 502 without leaking its details', async () => {
      const { storage } = setup({}, () =>
        Promise.reject(new Error('AccessDenied for arn:aws:iam::123456789012')),
      );
      const error: unknown = await storage
        .put(KEY, Buffer.from('x'), 'image/webp')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadGatewayException);
      expect(
        JSON.stringify((error as BadGatewayException).getResponse()),
      ).not.toContain('123456789012');
    });
  });

  describe('remove', () => {
    it('deletes the object', async () => {
      const { storage, sent } = setup();
      await storage.remove(KEY);
      const command = sent[0] as DeleteObjectCommand;
      expect(command).toBeInstanceOf(DeleteObjectCommand);
      expect(command.input).toEqual({ Bucket: 'shop-media', Key: KEY });
    });

    it('turns an S3 failure into a 502', async () => {
      const { storage } = setup({}, () => Promise.reject(new Error('boom')));
      await expect(storage.remove(KEY)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });
  });

  describe('urlFor', () => {
    it('joins the public address and the key', () => {
      expect(setup().storage.urlFor(KEY)).toBe(
        `https://cdn.example.com/${KEY}`,
      );
    });

    it('answers 503 without a public address', () => {
      expect(() =>
        setup({ publicBaseUrl: undefined }).storage.urlFor(KEY),
      ).toThrow(ServiceUnavailableException);
    });
  });

  describe('keyFor', () => {
    const { storage } = setup();

    it('gives back the key of an address it handed out', () => {
      expect(storage.keyFor(`https://cdn.example.com/${KEY}`)).toBe(KEY);
    });

    it('refuses an address on another host', () => {
      expect(storage.keyFor(`https://evil.example.com/${KEY}`)).toBeNull();
      // A host that only starts with ours.
      expect(
        storage.keyFor(`https://cdn.example.com.evil.io/${KEY}`),
      ).toBeNull();
    });

    it('refuses a path that is not one of our image keys', () => {
      for (const path of [
        'private/report.pdf',
        'images/../private/report.pdf',
        `${KEY}?x=1`,
        `${KEY}/more`,
      ]) {
        expect(storage.keyFor(`https://cdn.example.com/${path}`)).toBeNull();
      }
    });

    it('refuses everything when storage has no public address', () => {
      expect(
        setup({ publicBaseUrl: undefined }).storage.keyFor(
          `https://cdn.example.com/${KEY}`,
        ),
      ).toBeNull();
    });
  });
});
