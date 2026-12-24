import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { closeUserConnections } from '../services/events';
import { isValidObjectId, sendData, sendError } from '../middleware/response';

const updateUserStatusSchema = z.object({
  isActive: z.boolean({ message: 'isActive phải là kiểu boolean' }),
});

export async function listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const users = await User.find({})
      .select('name email role isActive createdAt')
      .sort({ createdAt: -1 })
      .lean();
    sendData(res, users);
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy người dùng');
      return;
    }
    const input = updateUserStatusSchema.parse(req.body);
    const target = await User.findById(req.params.id).select('role').lean();
    if (!target) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy người dùng');
      return;
    }

    if (target.role === 'ADMIN') {
      sendError(res, 403, 'CANNOT_MODIFY_ADMIN', 'Không thể khóa hoặc mở khóa tài khoản quản trị');
      return;
    }

    const updated = input.isActive
      ? await User.findOneAndUpdate(
          { _id: req.params.id, role: { $ne: 'ADMIN' } },
          { $set: { isActive: true } },
          { new: true }
        )
          .select('name email role isActive createdAt')
          .lean()
      : await User.findOneAndUpdate(
          { _id: req.params.id, role: { $ne: 'ADMIN' } },
          {
            $set: { isActive: false, refreshHash: null, refreshExpiresAt: null },
            $inc: { tokenVersion: 1 },
          },
          { new: true }
        )
          .select('name email role isActive createdAt')
          .lean();

    if (!updated) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy người dùng');
      return;
    }

    if (!input.isActive) {
      // Disconnect open SSE streams immediately after bumping tokenVersion
      closeUserConnections(String(updated._id));
    }

    sendData(res, {
      _id: String(updated._id),
      name: updated.name,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      createdAt: updated.createdAt,
    });
  } catch (err) {
    next(err);
  }
}
