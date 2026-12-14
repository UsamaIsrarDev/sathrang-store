import { Body, Controller, Get, Put } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateShippingDto } from './dto/update-shipping.dto';
import { UpdateTaxDto } from './dto/update-tax.dto';
import { SettingsService } from './settings.service';
import type { ShippingSettings, TaxSettings } from './settings.types';

/**
 * One route per key, so each value has its own validation and an unknown key is
 * a `404`. Money rules are for admins only, not managers.
 */
@Roles('ADMIN')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('shipping')
  getShipping(): Promise<ShippingSettings> {
    return this.settings.get('shipping');
  }

  @Put('shipping')
  setShipping(@Body() dto: UpdateShippingDto): Promise<ShippingSettings> {
    return this.settings.set('shipping', dto);
  }

  @Get('tax')
  getTax(): Promise<TaxSettings> {
    return this.settings.get('tax');
  }

  @Put('tax')
  setTax(@Body() dto: UpdateTaxDto): Promise<TaxSettings> {
    return this.settings.set('tax', dto);
  }
}
