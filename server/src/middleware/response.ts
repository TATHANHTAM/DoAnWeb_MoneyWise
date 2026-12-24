import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';

export function sendData<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ data });
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: Record<string, string>
): void {
  res.status(status).json({
    error: details ? { code, message, details } : { code, message },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    const details: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'form';
      if (!details[key]) details[key] = issue.message;
    }
    sendError(res, 400, 'VALIDATION_ERROR', err.issues[0]?.message ?? 'Dữ liệu không hợp lệ', details);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy dữ liệu');
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
    sendError(res, 409, 'CONFLICT', 'Dữ liệu bị trùng lặp');
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    sendError(res, 400, 'INVALID_JSON', 'JSON gửi lên không hợp lệ');
    return;
  }

  console.error('Unhandled API error:', err instanceof Error ? err.message : 'unknown');
  sendError(res, 500, 'INTERNAL_ERROR', 'Lỗi máy chủ, vui lòng thử lại');
}

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}
