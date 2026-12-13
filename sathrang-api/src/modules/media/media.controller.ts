import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/decorators/roles.decorator';
import { MAX_IMAGE_BYTES } from './image-rules';
import { MediaService } from './media.service';

@Roles('MANAGER', 'ADMIN')
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  /** `multipart/form-data` with one image in the `file` field. */
  @Post()
  @UseInterceptors(
    // Memory storage: the file is checked and sent to S3, never written to disk.
    // A bigger file is cut off with a 413 before it is held in memory.
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<{ url: string }> {
    return this.media.upload(file);
  }
}
