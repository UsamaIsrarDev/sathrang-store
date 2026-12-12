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
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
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

  /** Puts the refresh token in the cookie and keeps it out of the body. */
  private withCookie(res: Response, session: AuthSession): AuthResult {
    const { refresh, ...body } = session;
    setRefreshCookie(res, this.cookie, refresh.token, refresh.expiresAt);
    return body;
  }
}
