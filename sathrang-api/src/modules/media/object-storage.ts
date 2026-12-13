import type { ImageType } from './image-rules';

/**
 * Where uploaded images are kept. The rest of the API only knows this
 * contract, so S3 can be swapped (or faked in a test) without touching it.
 */
export abstract class ObjectStorage {
  /** Stores one image under `key`. Throws a 503 when storage is not set up. */
  abstract put(
    key: string,
    body: Buffer,
    contentType: ImageType,
  ): Promise<void>;

  /** Removes one image. Removing a missing key is not an error. */
  abstract remove(key: string): Promise<void>;

  /** The address browsers use to load the image. */
  abstract urlFor(key: string): string;

  /**
   * The key behind an address we handed out, or `null` for any other address.
   * This is how the API tells "an image we uploaded" from "any URL".
   */
  abstract keyFor(url: string): string | null;
}
