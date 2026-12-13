import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { toAddressView, type AddressView } from './address-view';
import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

/** The logged-in customer's own addresses. Every route needs an access token. */
@Controller('me/addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  async list(@CurrentUser('id') userId: string): Promise<AddressView[]> {
    return (await this.addresses.list(userId)).map(toAddressView);
  }

  @Post()
  async create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAddressDto,
  ): Promise<AddressView> {
    return toAddressView(await this.addresses.create(userId, dto));
  }

  @Patch(':id')
  async update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAddressDto,
  ): Promise<AddressView> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new FieldValidationException(
        'body',
        'Send at least one field to update',
      );
    }
    return toAddressView(await this.addresses.update(userId, id, dto));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.addresses.remove(userId, id);
  }
}
