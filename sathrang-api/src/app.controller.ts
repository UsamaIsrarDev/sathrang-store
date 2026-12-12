import { Controller, Get } from '@nestjs/common';
import { RawResponse } from './common/decorators/raw-response.decorator';
import { AppService, type ApiInfo } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @RawResponse()
  @Get()
  getInfo(): ApiInfo {
    return this.appService.getInfo();
  }
}
