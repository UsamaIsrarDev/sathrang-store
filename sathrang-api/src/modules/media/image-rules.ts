import { randomUUID } from 'node:crypto';

/** The largest image the API accepts, in bytes. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const EXTENSIONS: Record<ImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Every stored image lives under this name, so only such keys are ours. */
export const IMAGE_KEY_PATTERN =
  /^images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, signature: number[], at = 0): boolean {
  return signature.every((value, index) => bytes[at + index] === value);
}

/**
 * Looks at the first bytes of a file to see what it really is. The file name
 * and the `Content-Type` that a client sends are never trusted: anyone can
 * label a script or an SVG (which can carry scripts) as `image/png`.
 * Returns `null` for anything that is not a JPEG, PNG or WebP.
 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png';
  // WebP: "RIFF", four size bytes, then "WEBP".
  const riff = [0x52, 0x49, 0x46, 0x46];
  const webp = [0x57, 0x45, 0x42, 0x50];
  if (startsWith(bytes, riff) && startsWith(bytes, webp, 8)) {
    return 'image/webp';
  }
  return null;
}

/** A new, unguessable object key such as `images/<uuid>.webp`. */
export function newImageKey(type: ImageType): string {
  return `images/${randomUUID()}.${EXTENSIONS[type]}`;
}
