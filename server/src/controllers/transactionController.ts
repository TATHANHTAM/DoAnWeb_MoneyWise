import type { NextFunction, Request, Response } from 'express';
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import { Category } from '../models/Category';
import { Transaction } from '../models/Transaction';
import { Wallet } from '../models/Wallet';
import {
  isFutureVietnamDate,
  isOlderThanFiveYearsVietnamDate,
  isValidDateString,
  isValidMonthString,
  MAX_TRANSACTION_YEARS_BACK,
} from '../services/date';
import { emitUserChanged } from '../services/events';
import { runWithResourceTransaction } from '../services/integrity';
import { isValidObjectId, sendData, sendError } from '../middleware/response';

const HIGH_VALUE_THRESHOLD = 10_000_000;

const transactionFields = z.object({
  walletId: z.string().min(1, 'Vui lòng chọn ví'),
  categoryId: z.string().min(1, 'Vui lòng chọn danh mục'),
  type: z.enum(['INCOME', 'EXPENSE'], { message: 'Loại giao dịch phải là INCOME hoặc EXPENSE' }),
  amount: z
    .number({ invalid_type_error: 'Số tiền phải là số' })
    .int('Số tiền phải là số nguyên VND')
    .min(1, 'Số tiền phải lớn hơn 0')
    .refine(Number.isSafeInteger, 'Số tiền vượt giới hạn an toàn'),
  date: z
    .string()
    .refine(isValidDateString, 'Ngày không hợp lệ (định dạng YYYY-MM-DD)')
    .refine((d) => !isFutureVietnamDate(d), 'Ngày giao dịch không được ở tương lai'),
  note: z.string().trim().max(200, 'Ghi chú tối đa 200 ký tự').optional().default(''),
});

const createTransactionSchema = transactionFields.superRefine((data, ctx) => {
  if (isOlderThanFiveYearsVietnamDate(data.date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['date'],
      message: `Ngày giao dịch không được cũ hơn ${MAX_TRANSACTION_YEARS_BACK} năm`,
    });
  }
  if (data.amount >= HIGH_VALUE_THRESHOLD && data.note.trim().length < 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['note'],
      message: 'Giao dịch từ 10.000.000 đ trở lên cần ghi chú rõ mục đích (tối thiểu 5 ký tự)',
    });
  }
});

const updateTransactionSchema = transactionFields
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Cần ít nhất một trường để cập nhật');

type LinkError = { status: number; code: string; message: string; details?: Record<string, string> };

async function touchAndVerifyLinks(
  userId: string,
  walletId: string,
  categoryId: string,
  type: 'INCOME' | 'EXPENSE',
  session: ClientSession | null
): Promise<LinkError | null> {
  if (!isValidObjectId(walletId)) {
    return { status: 404, code: 'WALLET_NOT_FOUND', message: 'Không tìm thấy ví' };
  }
  if (!isValidObjectId(categoryId)) {
    return { status: 404, code: 'CATEGORY_NOT_FOUND', message: 'Không tìm thấy danh mục' };
  }

  // Write-lock parent documents inside the same transaction to serialize against delete/type-change
  const wallet = await Wallet.findOneAndUpdate(
    { _id: walletId, userId },
    { $inc: { lockVersion: 1 } },
    { session, new: false }
  )
    .select('_id')
    .lean();

  if (!wallet) {
    return { status: 404, code: 'WALLET_NOT_FOUND', message: 'Ví không thuộc tài khoản của bạn' };
  }

  const category = await Category.findOneAndUpdate(
    { _id: categoryId, userId },
    { $inc: { lockVersion: 1 } },
    { session, new: false }
  )
    .select('type')
    .lean();

  if (!category) {
    return {
      status: 404,
      code: 'CATEGORY_NOT_FOUND',
      message: 'Danh mục không thuộc tài khoản của bạn',
    };
  }
  if (category.type !== type) {
    return {
      status: 400,
      code: 'TYPE_MISMATCH',
      message: 'Loại giao dịch không khớp loại danh mục',
      details: { categoryId: 'Loại giao dịch không khớp loại danh mục' },
    };
  }
  return null;
}

export async function listTransactions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter: Record<string, unknown> = { userId: req.user!._id };

    if (typeof req.query.month === 'string' && req.query.month.length > 0) {
      if (!isValidMonthString(req.query.month)) {
        sendError(res, 400, 'INVALID_MONTH', 'Tháng phải có định dạng YYYY-MM');
        return;
      }
      filter.date = { $regex: `^${req.query.month}-` };
    }

    if (req.query.type === 'INCOME' || req.query.type === 'EXPENSE') {
      filter.type = req.query.type;
    }

    if (typeof req.query.walletId === 'string' && isValidObjectId(req.query.walletId)) {
      filter.walletId = req.query.walletId;
    }

    if (typeof req.query.categoryId === 'string' && isValidObjectId(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }

    const items = await Transaction.find(filter)
      .populate('walletId', 'name')
      .populate('categoryId', 'name type')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    sendData(res, items);
  } catch (err) {
    next(err);
  }
}

export async function getTransaction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }
    const item = await Transaction.findOne({ _id: req.params.id, userId: req.user!._id })
      .populate('walletId', 'name')
      .populate('categoryId', 'name type')
      .lean();
    if (!item) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }
    sendData(res, item);
  } catch (err) {
    next(err);
  }
}

export async function createTransaction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createTransactionSchema.parse(req.body);
    const userId = req.user!._id;

    const result = await runWithResourceTransaction(
      [`wallet:${input.walletId}`, `category:${input.categoryId}`],
      async (session) => {
        const linkErr = await touchAndVerifyLinks(
          userId,
          input.walletId,
          input.categoryId,
          input.type,
          session
        );
        if (linkErr) return { error: linkErr };

        const [created] = await Transaction.create(
          [
            {
              userId,
              walletId: input.walletId,
              categoryId: input.categoryId,
              type: input.type,
              amount: input.amount,
              date: input.date,
              note: input.note,
            },
          ],
          session ? { session } : undefined
        );
        return { id: created._id };
      }
    );

    if ('error' in result && result.error) {
      sendError(res, result.error.status, result.error.code, result.error.message, result.error.details);
      return;
    }

    const populated = await Transaction.findById(result.id)
      .populate('walletId', 'name')
      .populate('categoryId', 'name type')
      .lean();

    emitUserChanged(userId, 'transaction');
    sendData(res, populated, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateTransaction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }
    const input = updateTransactionSchema.parse(req.body);
    const userId = req.user!._id;

    const existingPreview = await Transaction.findOne({ _id: req.params.id, userId })
      .select('walletId categoryId')
      .lean();
    if (!existingPreview) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }

    const lockKeys = [
      `tx:${req.params.id}`,
      `wallet:${String(existingPreview.walletId)}`,
      `category:${String(existingPreview.categoryId)}`,
    ];
    if (input.walletId) lockKeys.push(`wallet:${input.walletId}`);
    if (input.categoryId) lockKeys.push(`category:${input.categoryId}`);

    const result = await runWithResourceTransaction(lockKeys, async (session) => {
      const existing = await Transaction.findOne({ _id: req.params.id, userId }).session(session);
      if (!existing) {
        return {
          error: { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy giao dịch' } as LinkError,
        };
      }

      const nextWalletId = input.walletId ?? String(existing.walletId);
      const nextCategoryId = input.categoryId ?? String(existing.categoryId);
      const nextType = input.type ?? existing.type;
      const nextAmount = input.amount ?? existing.amount;
      const nextDate = input.date ?? existing.date;
      const nextNote = input.note !== undefined ? input.note : existing.note;

      // Validate merged state on PATCH
      if (input.date !== undefined && isOlderThanFiveYearsVietnamDate(nextDate)) {
        return {
          error: {
            status: 400,
            code: 'VALIDATION_ERROR',
            message: `Ngày giao dịch không được cũ hơn ${MAX_TRANSACTION_YEARS_BACK} năm`,
            details: { date: `Ngày giao dịch không được cũ hơn ${MAX_TRANSACTION_YEARS_BACK} năm` },
          } as LinkError,
        };
      }

      if (nextAmount >= HIGH_VALUE_THRESHOLD && nextNote.trim().length < 5) {
        return {
          error: {
            status: 400,
            code: 'VALIDATION_ERROR',
            message: 'Giao dịch từ 10.000.000 đ trở lên cần ghi chú rõ mục đích (tối thiểu 5 ký tự)',
            details: {
              note: 'Giao dịch từ 10.000.000 đ trở lên cần ghi chú rõ mục đích (tối thiểu 5 ký tự)',
            },
          } as LinkError,
        };
      }

      const linkErr = await touchAndVerifyLinks(
        userId,
        nextWalletId,
        nextCategoryId,
        nextType,
        session
      );
      if (linkErr) return { error: linkErr };

      existing.walletId = nextWalletId as unknown as typeof existing.walletId;
      existing.categoryId = nextCategoryId as unknown as typeof existing.categoryId;
      existing.type = nextType;
      existing.amount = nextAmount;
      existing.date = nextDate;
      existing.note = nextNote;

      await existing.save(session ? { session } : undefined);
      return { id: existing._id };
    });

    if ('error' in result && result.error) {
      sendError(res, result.error.status, result.error.code, result.error.message, result.error.details);
      return;
    }

    const populated = await Transaction.findById(result.id)
      .populate('walletId', 'name')
      .populate('categoryId', 'name type')
      .lean();

    emitUserChanged(userId, 'transaction');
    sendData(res, populated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTransaction(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }
    const deleted = await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!._id,
    }).lean();
    if (!deleted) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy giao dịch');
      return;
    }
    emitUserChanged(req.user!._id, 'transaction');
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
