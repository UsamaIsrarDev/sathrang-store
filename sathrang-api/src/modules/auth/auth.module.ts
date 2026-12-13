import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { AuthConfig } from '../../config/auth.config';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JWT_ALGORITHM } from './guards/jwt-auth.guard';
import { PasswordManagementService } from './password-management.service';
import { PasswordService } from './password.service';
import { SessionsService } from './sessions.service';

/**
 * The global guards (`JwtAuthGuard`, `RolesGuard`) are registered in
 * `AppModule`, next to the rate limiter, so their order is visible in one place.
 * This module exports what they need.
 */
@Module({
  imports: [
    UsersModule,
    MailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const { accessSecret, accessTtlSeconds } =
          config.getOrThrow<AuthConfig>('auth');
        return {
          secret: accessSecret,
          signOptions: {
            algorithm: JWT_ALGORITHM,
            expiresIn: accessTtlSeconds,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordManagementService,
    PasswordService,
    SessionsService,
  ],
  exports: [JwtModule, UsersModule],
})
export class AuthModule {}
