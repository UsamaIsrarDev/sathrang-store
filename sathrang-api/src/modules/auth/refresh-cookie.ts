import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../../app.setup';
import type { AuthConfig } from '../../config/auth.config';

type CookieConfig = AuthConfig['refreshCookie'];

// The browser only sends the cookie to the auth routes (refresh and logout),
// not to every API call.
const COOKIE_PATH = `/${API_PREFIX}/auth`;

function baseOptions(config: CookieConfig): CookieOptions {
  return {
    httpOnly: true, // JavaScript on the page can never read it
    secure: config.secure,
    sameSite: config.sameSite,
    path: COOKIE_PATH,
  };
}

export function setRefreshCookie(
  res: Response,
  config: CookieConfig,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(config.name, token, {
    ...baseOptions(config),
    expires: expiresAt,
  });
}

/** The options must match the ones used to set it, or the browser keeps it. */
export function clearRefreshCookie(res: Response, config: CookieConfig): void {
  res.clearCookie(config.name, baseOptions(config));
}

export function readRefreshCookie(
  req: Request,
  config: CookieConfig,
): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[
    config.name
  ];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
