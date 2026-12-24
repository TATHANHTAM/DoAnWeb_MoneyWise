import type { NextFunction, Request, Response } from 'express';
import { User, type UserRole } from '../models/User';
import { ACCESS_COOKIE, verifyAccessToken } from '../services/token';
import { sendError } from './response';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  tokenVersion: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

const DEV_LOOPBACK_RE = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function getAllowedOrigins(): string[] {
  const raw = process.env.CLIENT_URL || 'http://localhost:3000';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string): boolean {
  const normalized = origin.replace(/\/$/, '');
  if (getAllowedOrigins().includes(normalized)) {
    return true;
  }
  return process.env.NODE_ENV !== 'production' && DEV_LOOPBACK_RE.test(normalized);
}

export function checkOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.headers.origin;
  if (!origin) {
    // Allow non-browser clients (curl, server-to-server) without Origin header
    next();
    return;
  }

  if (!isAllowedOrigin(origin)) {
    sendError(res, 403, 'INVALID_ORIGIN', 'Nguồn yêu cầu không được phép');
    return;
  }

  next();
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    if (!token) {
      sendError(res, 401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
      return;
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      sendError(res, 401, 'TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn');
      return;
    }

    const user = await User.findById(payload.sub)
      .select('name email role isActive tokenVersion')
      .lean();

    if (!user) {
      sendError(res, 401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
      return;
    }

    if (!user.isActive) {
      sendError(res, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
      return;
    }

    const currentVersion = user.tokenVersion ?? 0;
    if (payload.tv !== currentVersion) {
      sendError(res, 401, 'SESSION_REVOKED', 'Phiên đăng nhập đã bị thu hồi');
      return;
    }

    req.user = {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      tokenVersion: currentVersion,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
    return;
  }
  if (req.user.role !== 'ADMIN') {
    sendError(res, 403, 'FORBIDDEN', 'Bạn không có quyền truy cập chức năng này');
    return;
  }
  next();
}
