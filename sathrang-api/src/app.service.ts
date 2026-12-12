import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from './config/app.config';

export interface ApiInfo {
  name: string;
  version: string;
  environment: AppConfig['nodeEnv'];
}

@Injectable()
export class AppService {
  constructor(private readonly config: ConfigService) {}

  getInfo(): ApiInfo {
    const { nodeEnv } = this.config.getOrThrow<AppConfig>('app');
    return { name: 'Sathrang API', version: 'v1', environment: nodeEnv };
  }
}
