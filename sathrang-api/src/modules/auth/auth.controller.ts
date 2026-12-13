import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthConfig } from '../../config/auth.config';
import { AuthService, type AuthResult, type AuthSession } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PasswordManagementService } from './password-management.service';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';
import type { SessionMeta } from './sessions.service';

// Stricter than the general limit: these routes are what password guessing and
// bulk sign-ups go through. Each route has its own counter per IP.
const SENSITIVE_LIMIT = { default: { limit: 5, ttl: 60_000 } };

function metaFrom(req: Request): SessionMeta {
  return {
    userAgent: req.get('user-agent')?.slice(0, 255),
    ip: req.ip,
  };
}

@Controller('auth')
export class AuthController {
  private readonly cookie: AuthConfig['refreshCookie'];

  constructor(
    private readonly auth: AuthService,
    private readonly passwordManagement: PasswordManagementService,
    config: ConfigService,
  ) {
    this.cookie = config.getOrThrow<AuthConfig>('auth').refreshCookie;
  }

  @Public()
  @Throttle(SENSITIVE_LIMIT)
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    return this.withCookie(res, await this.auth.register(dto, metaFrom(req)));
  }

  @Public()
  @Throttle(SENSITIVE_LIMIT)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    return this.withCookie(res, await this.auth.login(dto, metaFrom(req)));
  }

  /** Public: the refresh cookie is the credential, not the access token. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string }> {
    const token = readRefreshCookie(req, this.cookie);
    try {
      if (!token) {
        throw new UnauthorizedException('Missing refresh token');
      }
      const { accessToken, refresh } = await this.auth.refresh(
        token,
        metaFrom(req),
      );
      setRefreshCookie(res, this.cookie, refresh.token, refresh.expiresAt);
      return { accessToken };
    } catch (error) {
      // A rejected cookie is useless, so the browser should drop it.
      clearRefreshCookie(res, this.cookie);
      throw error;
    }
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(userId, readRefreshCookie(req, this.cookie));
    clearRefreshCookie(res, this.cookie);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser('id') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logoutAll(userId);
    clearRefreshCookie(res, this.cookie);
  }

  /** Always `204`, whether or not the email has an account. */
  @Public()
  @Throttle(SENSITIVE_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.passwordManagement.requestReset(dto.email);
  }

  /** Public: the reset token in the body is the credential. */
  @Public()
  @Throttle(SENSITIVE_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.passwordManagement.reset(dto.token, dto.newPassword);
  }

  // Limited like login, because a stolen access token could otherwise be used
  // to guess the current password.
  @Throttle(SENSITIVE_LIMIT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('change-password')
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const refresh = await this.passwordManagement.change(
      userId,
      dto.currentPassword,
      dto.newPassword,
      metaFrom(req),
    );
    // Every old session is gone, so this device gets a new cookie.
    setRefreshCookie(res, this.cookie, refresh.token, refresh.expiresAt);
  }

  /** Puts the refresh token in the cookie and keeps it out of the body. */
  private withCookie(res: Response, session: AuthSession): AuthResult {
    const { refresh, ...body } = session;
    setRefreshCookie(res, this.cookie, refresh.token, refresh.expiresAt);
    return body;
  }
}
