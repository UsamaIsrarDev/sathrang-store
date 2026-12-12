import { Controller, Get } from '@nestjs/common';
import { Public } from './modules/auth/decorators/public.decorator';
import { RawResponse } from './common/decorators/raw-response.decorator';
import { AppService, type ApiInfo } from './app.service';

@Public()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @RawResponse()
  @Get()
  getInfo(): ApiInfo {
    return this.appService.getInfo();
  }
}
