import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { InMemoryStorage } from '../../../test/helpers/in-memory-storage';
import { MAX_IMAGE_BYTES } from './image-rules';
import { MediaService } from './media.service';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

function file(buffer: Buffer, size = buffer.length): Express.Multer.File {
  return { buffer, size } as Express.Multer.File;
}

describe('MediaService.upload', () => {
  let storage: InMemoryStorage;
  let service: MediaService;

  beforeEach(() => {
    storage = new InMemoryStorage();
    service = new MediaService(storage);
  });

  it('stores a valid image and returns its address', async () => {
    const { url } = await service.upload(file(PNG));

    const key = storage.keyFor(url);
    expect(key).toMatch(/^images\/.+\.png$/);
    expect(storage.files.get(key!)).toEqual({
      body: PNG,
      contentType: 'image/png',
    });
  });

  it('asks for a file when none was sent', async () => {
    await expect(service.upload(undefined)).rejects.toBeInstanceOf(
      FieldValidationException,
    );
    await expect(service.upload(file(Buffer.alloc(0)))).rejects.toBeInstanceOf(
      FieldValidationException,
    );
    expect(storage.files.size).toBe(0);
  });

  it('refuses a file that only claims to be an image', async () => {
    await expect(
      service.upload(file(Buffer.from('<svg onload="alert(1)"/>'))),
    ).rejects.toBeInstanceOf(FieldValidationException);
    expect(storage.files.size).toBe(0);
  });

  it('refuses a file over 5 MB', async () => {
    await expect(
      service.upload(file(PNG, MAX_IMAGE_BYTES + 1)),
    ).rejects.toBeInstanceOf(FieldValidationException);
    expect(storage.files.size).toBe(0);
  });

  it('passes a storage failure on', async () => {
    storage.failing = true;
    await expect(service.upload(file(PNG))).rejects.toThrow();
  });
});
