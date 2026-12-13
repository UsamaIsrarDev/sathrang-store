import { Injectable } from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { detectImageType, MAX_IMAGE_BYTES, newImageKey } from './image-rules';
import { ObjectStorage } from './object-storage';

@Injectable()
export class MediaService {
  constructor(private readonly storage: ObjectStorage) {}

  /** Checks the file by its content, stores it and returns its public URL. */
  async upload(
    file: Express.Multer.File | undefined,
  ): Promise<{ url: string }> {
    if (!file || file.size === 0) {
      throw new FieldValidationException(
        'file',
        'Send an image in the "file" field (multipart/form-data)',
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new FieldValidationException(
        'file',
        'The image is larger than 5 MB',
      );
    }
    const type = detectImageType(file.buffer);
    if (!type) {
      throw new FieldValidationException(
        'file',
        'The file must be a JPEG, PNG or WebP image',
      );
    }
    const key = newImageKey(type);
    await this.storage.put(key, file.buffer, type);
    return { url: this.storage.urlFor(key) };
  }
}
