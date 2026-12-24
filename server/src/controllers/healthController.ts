import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { sendData, sendError } from '../middleware/response';

export function getHealth(_req: Request, res: Response): void {
  if (mongoose.connection.readyState === 1) {
    sendData(res, { status: 'ok', db: 'connected' });
    return;
  }
  sendError(res, 503, 'DB_UNAVAILABLE', 'Cơ sở dữ liệu chưa sẵn sàng');
}
