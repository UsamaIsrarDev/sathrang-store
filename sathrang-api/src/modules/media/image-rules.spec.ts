import {
  detectImageType,
  IMAGE_KEY_PATTERN,
  MAX_IMAGE_BYTES,
  newImageKey,
} from './image-rules';

const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (value: string) => new TextEncoder().encode(value);

describe('detectImageType', () => {
  it('recognises a JPEG', () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe(
      'image/jpeg',
    );
  });

  it('recognises a PNG', () => {
    expect(
      detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)),
    ).toBe('image/png');
  });

  it('recognises a WebP', () => {
    const file = Uint8Array.from([
      ...text('RIFF'),
      0x24,
      0,
      0,
      0,
      ...text('WEBPVP8 '),
    ]);
    expect(detectImageType(file)).toBe('image/webp');
  });

  it('rejects other RIFF files such as WAV audio', () => {
    const wav = Uint8Array.from([
      ...text('RIFF'),
      0x24,
      0,
      0,
      0,
      ...text('WAVEfmt '),
    ]);
    expect(detectImageType(wav)).toBeNull();
  });

  it('rejects an SVG, a script and a GIF, whatever they are called', () => {
    expect(
      detectImageType(text('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toBeNull();
    expect(detectImageType(text('<script>alert(1)</script>'))).toBeNull();
    expect(detectImageType(text('GIF89a......'))).toBeNull();
  });

  it('rejects an empty or a very short file', () => {
    expect(detectImageType(new Uint8Array())).toBeNull();
    expect(detectImageType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectImageType(bytes(0x89, 0x50, 0x4e))).toBeNull();
  });
});

describe('newImageKey', () => {
  it('makes a key of the allowed shape with the right extension', () => {
    expect(newImageKey('image/jpeg')).toMatch(IMAGE_KEY_PATTERN);
    expect(newImageKey('image/png')).toMatch(/\.png$/);
    expect(newImageKey('image/webp')).toMatch(/\.webp$/);
  });

  it('never repeats', () => {
    expect(newImageKey('image/png')).not.toBe(newImageKey('image/png'));
  });
});

describe('IMAGE_KEY_PATTERN', () => {
  it('refuses keys that are not ours', () => {
    for (const key of [
      'images/../secret.png',
      'other/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.png',
      'images/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.svg',
      'images/0b3a4c5e-1a2b-4c3d-8e9f-0123456789ab.png/extra',
      'images/not-a-uuid.png',
    ]) {
      expect(IMAGE_KEY_PATTERN.test(key)).toBe(false);
    }
  });
});

describe('MAX_IMAGE_BYTES', () => {
  it('is 5 MB', () => {
    expect(MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
  });
});
