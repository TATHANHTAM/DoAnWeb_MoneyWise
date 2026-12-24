import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { Transaction } from '../models/Transaction';
import { Wallet } from '../models/Wallet';
import { emitUserChanged } from '../services/events';
import { runWithResourceTransaction } from '../services/integrity';
import { isValidObjectId, sendData, sendError } from '../middleware/response';

const createWalletSchema = z.object({
  name: z.string().trim().min(1, 'Tên ví không được trống').max(60, 'Tên ví tối đa 60 ký tự'),
  initialBalance: z
    .number({ invalid_type_error: 'Số dư đầu kỳ phải là số' })
    .int('Số dư đầu kỳ phải là số nguyên')
    .min(0, 'Số dư đầu kỳ không được âm')
    .refine(Number.isSafeInteger, 'Số tiền vượt giới hạn an toàn'),
});

const updateWalletSchema = createWalletSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Cần ít nhất một trường để cập nhật');

export async function listWallets(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const wallets = await Wallet.find({ userId: req.user!._id })
      .sort({ createdAt: 1 })
      .lean();
    sendData(res, wallets);
  } catch (err) {
    next(err);
  }
}

export async function getWallet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ví');
      return;
    }
    const wallet = await Wallet.findOne({ _id: req.params.id, userId: req.user!._id }).lean();
    if (!wallet) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ví');
      return;
    }
    sendData(res, wallet);
  } catch (err) {
    next(err);
  }
}

export async function createWallet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createWalletSchema.parse(req.body);
    const dup = await Wallet.exists({ userId: req.user!._id, name: input.name });
    if (dup) {
      sendError(res, 409, 'WALLET_DUPLICATE', 'Tên ví đã tồn tại');
      return;
    }
    const wallet = await Wallet.create({
      userId: req.user!._id,
      name: input.name,
      initialBalance: input.initialBalance,
    });
    emitUserChanged(req.user!._id, 'wallet');
    sendData(res, wallet, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateWallet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ví');
      return;
    }
    const input = updateWalletSchema.parse(req.body);
    const existing = await Wallet.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!existing) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ví');
      return;
    }

    if (input.name !== undefined && input.name !== existing.name) {
      const dup = await Wallet.exists({
        userId: req.user!._id,
        name: input.name,
        _id: { $ne: existing._id },
      });
      if (dup) {
        sendError(res, 409, 'WALLET_DUPLICATE', 'Tên ví đã tồn tại');
        return;
      }
      existing.name = input.name;
    }

    if (input.initialBalance !== undefined) {
      existing.initialBalance = input.initialBalance;
    }

    await existing.save();
    emitUserChanged(req.user!._id, 'wallet');
    sendData(res, existing);
  } catch (err) {
    next(err);
  }
}

export async function deleteWallet(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ví');
      return;
    }
    const userId = req.user!._id;
    const walletId = req.params.id;

    const result = await runWithResourceTransaction([`wallet:${walletId}`], async (session) => {
      const wallet = await Wallet.findOneAndUpdate(
        { _id: walletId, userId },
        { $inc: { lockVersion: 1 } },
        { session, new: false }
      )
        .select('_id')
        .lean();

      if (!wallet) {
        return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy ví' };
      }

      const used = await Transaction.exists({ userId, walletId: wallet._id }).session(session);
      if (used) {
        return {
          status: 409,
          code: 'WALLET_IN_USE',
          message: 'Không thể xóa ví đang có giao dịch',
        };
      }

      await Wallet.deleteOne({ _id: wallet._id, userId }, session ? { session } : undefined);
      return null;
    });

    if (result) {
      sendError(res, result.status, result.code, result.message);
      return;
    }

    emitUserChanged(userId, 'wallet');
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
