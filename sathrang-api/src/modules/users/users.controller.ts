import {
  Body,
  Controller,
  Get,
  Patch,
  UnauthorizedException,
} from '@nestjs/common';
import { FieldValidationException } from '../../common/exceptions/field-validation.exception';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { toUserProfile, type UserProfile } from './user-profile';
import { UsersService } from './users.service';

/** The logged-in customer's own account. Every route needs an access token. */
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async getProfile(@CurrentUser('id') userId: string): Promise<UserProfile> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    return toUserProfile(user);
  }

  @Patch()
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    const { firstName, lastName, phone, country } = dto;
    const changes = { firstName, lastName, phone, country };
    if (Object.values(changes).every((value) => value === undefined)) {
      throw new FieldValidationException(
        'body',
        'Send at least one field to update',
      );
    }
    return toUserProfile(await this.users.updateProfile(userId, changes));
  }
}
