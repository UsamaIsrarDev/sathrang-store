import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { NormalizeEmail, Trim, UpperCase } from '../../auth/dto/normalize';
import { Omittable } from '../../catalog/admin/dto/fields';
import { OrderAddressDto } from './order-address.dto';

export class PlaceOrderDto {
  /** Required for a guest. A customer's account email is the default. */
  @Omittable()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  /** A saved address (customers only) or `shippingAddress`, not both. */
  @Omittable()
  @IsUUID()
  shippingAddressId?: string;

  @Omittable()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  shippingAddress?: OrderAddressDto;

  /** Left out, the order is billed to the shipping address. */
  @Omittable()
  @IsUUID()
  billingAddressId?: string;

  @Omittable()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  billingAddress?: OrderAddressDto;

  @Omittable()
  @UpperCase()
  @IsString()
  @MaxLength(32)
  couponCode?: string;

  // PayPal is added with its own integration.
  @IsIn(['STRIPE'])
  paymentProvider: 'STRIPE';

  @Omittable()
  @Trim()
  @IsString()
  @MaxLength(500)
  note?: string;
}
