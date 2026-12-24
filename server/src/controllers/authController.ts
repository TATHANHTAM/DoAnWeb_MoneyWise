import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { closeUserConnections } from '../services/events';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  clearAuthCookies,
  generateRefreshToken,
  hashToken,
  setAuthCookies,
  signAccessToken,
  verifyAccessToken,
} from '../services/token';
import { sendData, sendError } from '../middleware/response';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Tên cần ít nhất 2 ký tự').max(80, 'Tên tối đa 80 ký tự'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu cần ít nhất 6 ký tự').max(128, 'Mật khẩu quá dài'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

function toSafeUser(user: {
  _id: unknown;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  isActive: boolean;
}) {
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: input.email }).select('_id').lean();
    if (existing) {
      sendError(res, 409, 'EMAIL_EXISTS', 'Email đã được đăng ký', {
        email: 'Email này đã có tài khoản',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const refresh = generateRefreshToken();

    // Public registration always creates USER regardless of request body
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'USER',
      isActive: true,
      tokenVersion: 0,
      refreshHash: refresh.hash,
      refreshExpiresAt: refresh.expiresAt,
    });

    const accessToken = signAccessToken(String(user._id), user.role, 0);
    setAuthCookies(res, accessToken, refresh.raw);
    sendData(res, { user: toSafeUser(user) }, 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email }).lean();
    if (!user) {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
      return;
    }

    const matched = await bcrypt.compare(input.password, user.passwordHash);
    if (!matched) {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
      return;
    }

    if (!user.isActive) {
      sendError(res, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
      return;
    }

    const refresh = generateRefreshToken();
    const updated = await User.findOneAndUpdate(
      { _id: user._id, isActive: true },
      { $set: { refreshHash: refresh.hash, refreshExpiresAt: refresh.expiresAt } },
      { new: true }
    )
      .select('name email role isActive tokenVersion')
      .lean();

    if (!updated) {
      sendError(res, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
      return;
    }

    const accessToken = signAccessToken(
      String(updated._id),
      updated.role,
      updated.tokenVersion ?? 0
    );
    setAuthCookies(res, accessToken, refresh.raw);
    sendData(res, { user: toSafeUser(updated) });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const rawRefresh = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!rawRefresh) {
      sendError(res, 401, 'REFRESH_MISSING', 'Không tìm thấy phiên gia hạn');
      return;
    }

    const incomingHash = hashToken(rawRefresh);
    const nextRefresh = generateRefreshToken();

    // Atomic single-consumption rotation only when account is active and token unexpired
    const rotated = await User.findOneAndUpdate(
      {
        refreshHash: incomingHash,
        refreshExpiresAt: { $gt: new Date() },
        isActive: true,
      },
      {
        $set: {
          refreshHash: nextRefresh.hash,
          refreshExpiresAt: nextRefresh.expiresAt,
        },
      },
      { new: true }
    )
      .select('name email role isActive tokenVersion')
      .lean();

    if (!rotated) {
      const lockedUser = await User.findOneAndUpdate(
        { refreshHash: incomingHash, isActive: false },
        {
          $set: { refreshHash: null, refreshExpiresAt: null },
          $inc: { tokenVersion: 1 },
        },
        { new: true }
      )
        .select('_id')
        .lean();

      if (lockedUser) {
        closeUserConnections(String(lockedUser._id));
        clearAuthCookies(res);
        sendError(res, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
        return;
      }

      // Do NOT clear cookies here so a losing concurrent tab cannot wipe a winning tab's cookies
      sendError(res, 401, 'REFRESH_INVALID', 'Phiên làm mới không hợp lệ hoặc đã hết hạn');
      return;
    }

    const accessToken = signAccessToken(
      String(rotated._id),
      rotated.role,
      rotated.tokenVersion ?? 0
    );
    setAuthCookies(res, accessToken, nextRefresh.raw);
    sendData(res, { user: toSafeUser(rotated) });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    let userId: string | null = null;
    const rawRefresh = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    const rawAccess = req.cookies?.[ACCESS_COOKIE] as string | undefined;

    if (rawRefresh) {
      const found = await User.findOneAndUpdate(
        { refreshHash: hashToken(rawRefresh) },
        {
          $set: { refreshHash: null, refreshExpiresAt: null },
          $inc: { tokenVersion: 1 },
        },
        { new: true }
      )
        .select('_id')
        .lean();
      if (found) userId = String(found._id);
    }

    if (!userId && rawAccess) {
      try {
        const decoded = verifyAccessToken(rawAccess);
        userId = decoded.sub;
        await User.findByIdAndUpdate(userId, {
          $set: { refreshHash: null, refreshExpiresAt: null },
          $inc: { tokenVersion: 1 },
        });
      } catch {
        // Ignore expired/invalid access token during logout
      }
    }

    if (userId) {
      closeUserConnections(userId);
    }

    clearAuthCookies(res);
    sendData(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
}

export function me(req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  if (!req.user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
    return;
  }
  sendData(res, { user: toSafeUser(req.user) });
}
