import crypto from 'crypto';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../models/User';

export const ACCESS_COOKIE = 'mw_access';
export const REFRESH_COOKIE = 'mw_refresh';

const ACCESS_TTL_SEC = 15 * 60;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_SSE_TTL_SEC = 5 * 60;

interface AccessPayload {
  sub: string;
  role: UserRole;
  tv: number;
  purpose: 'access';
}

interface SsePayload {
  sub: string;
  tv: number;
  purpose: 'sse';
  exp?: number;
}

function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error('Missing JWT_ACCESS_SECRET environment variable');
  }
  return secret;
}

function getSseTtlSec(): number {
  const raw = Number(process.env.SSE_TOKEN_TTL_SEC);
  if (Number.isInteger(raw) && raw > 0) {
    return raw;
  }
  return DEFAULT_SSE_TTL_SEC;
}

export function signAccessToken(
  userId: string,
  role: UserRole,
  tokenVersion: number
): string {
  return jwt.sign(
    { sub: userId, role, tv: tokenVersion, purpose: 'access' },
    getAccessSecret(),
    { expiresIn: ACCESS_TTL_SEC }
  );
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as Partial<AccessPayload>;
  if (
    !decoded ||
    decoded.purpose !== 'access' ||
    !decoded.sub ||
    typeof decoded.tv !== 'number'
  ) {
    throw new Error('Invalid access token payload');
  }
  return decoded as AccessPayload;
}

export function signSseToken(
  userId: string,
  tokenVersion: number
): { token: string; expiresIn: number } {
  const expiresIn = getSseTtlSec();
  const token = jwt.sign(
    { sub: userId, tv: tokenVersion, purpose: 'sse' },
    getAccessSecret(),
    { expiresIn }
  );
  return { token, expiresIn };
}

export function verifySseToken(token: string): {
  userId: string;
  tv: number;
  expiresAtMs: number;
} {
  const decoded = jwt.verify(token, getAccessSecret()) as Partial<SsePayload>;
  if (
    !decoded ||
    decoded.purpose !== 'sse' ||
    !decoded.sub ||
    typeof decoded.tv !== 'number'
  ) {
    throw new Error('Invalid SSE token payload');
  }
  const expiresAtMs = decoded.exp
    ? decoded.exp * 1000
    : Date.now() + getSseTtlSec() * 1000;
  return { userId: decoded.sub, tv: decoded.tv, expiresAtMs };
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateRefreshToken(): { raw: string; hash: string; expiresAt: Date } {
  const raw = crypto.randomBytes(32).toString('hex');
  return {
    raw,
    hash: hashToken(raw),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  };
}

function cookieBaseOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshRaw: string): void {
  const base = cookieBaseOptions();
  res.cookie(ACCESS_COOKIE, accessToken, { ...base, maxAge: ACCESS_TTL_SEC * 1000 });
  res.cookie(REFRESH_COOKIE, refreshRaw, { ...base, maxAge: REFRESH_TTL_MS });
}

export function clearAuthCookies(res: Response): void {
  const base = cookieBaseOptions();
  res.clearCookie(ACCESS_COOKIE, base);
  res.clearCookie(REFRESH_COOKIE, base);
}
