import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/User';
import { addSseClient } from '../services/events';
import { signSseToken, verifySseToken } from '../services/token';
import { sendData, sendError } from '../middleware/response';

export function issueEventToken(req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  const { token, expiresIn } = signSseToken(req.user!._id, req.user!.tokenVersion);
  sendData(res, { token, expiresIn });
}

export async function subscribeEvents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Strictly require Authorization Bearer header; reject URL query tokens
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      sendError(res, 401, 'SSE_UNAUTHORIZED', 'Thiếu token sự kiện trong header Authorization');
      return;
    }

    const rawToken = authHeader.slice('Bearer '.length).trim();
    let verified;
    try {
      verified = verifySseToken(rawToken);
    } catch {
      sendError(res, 401, 'SSE_TOKEN_INVALID', 'Token sự kiện không hợp lệ hoặc đã hết hạn');
      return;
    }

    const user = await User.findById(verified.userId).select('isActive tokenVersion').lean();
    if (!user || !user.isActive) {
      sendError(res, 403, 'ACCOUNT_LOCKED', 'Tài khoản không khả dụng');
      return;
    }

    if (verified.tv !== (user.tokenVersion ?? 0)) {
      sendError(res, 401, 'SESSION_REVOKED', 'Phiên đăng nhập đã bị thu hồi');
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    addSseClient(verified.userId, res, verified.expiresAtMs);
  } catch (err) {
    next(err);
  }
}
