import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StorageConfig } from '../../config/storage.config';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { ObjectStorage } from './object-storage';
import { S3ObjectStorage } from './s3-object-storage';

@Module({
  controllers: [MediaController],
  providers: [
    MediaService,
    {
      provide: ObjectStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new S3ObjectStorage(config.getOrThrow<StorageConfig>('storage')),
    },
  ],
  exports: [ObjectStorage],
})
export class MediaModule {}
