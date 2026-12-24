import type { NextFunction, Request, Response } from 'express';
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import { Budget } from '../models/Budget';
import { Category } from '../models/Category';
import {
  isValidMonthString,
  isWithinBudgetMonthRange,
  MAX_BUDGET_MONTHS_OFFSET,
} from '../services/date';
import { emitUserChanged } from '../services/events';
import { runWithResourceTransaction } from '../services/integrity';
import { isValidObjectId, sendData, sendError } from '../middleware/response';

const MIN_BUDGET_LIMIT = 10_000;
const BUDGET_STEP = 1_000;

const budgetFields = z.object({
  categoryId: z.string().min(1, 'Vui lòng chọn danh mục chi'),
  month: z.string().refine(isValidMonthString, 'Tháng phải có định dạng YYYY-MM'),
  limit: z
    .number({ invalid_type_error: 'Hạn mức phải là số' })
    .int('Hạn mức phải là số nguyên VND')
    .min(MIN_BUDGET_LIMIT, 'Hạn mức tối thiểu 10.000 đ')
    .refine((v) => v % BUDGET_STEP === 0, 'Hạn mức phải là bội số của 1.000 đ')
    .refine(Number.isSafeInteger, 'Hạn mức vượt giới hạn an toàn'),
});

const createBudgetSchema = budgetFields.refine(
  (data) => isWithinBudgetMonthRange(data.month),
  {
    path: ['month'],
    message: `Tháng áp dụng chỉ cho phép trong khoảng ±${MAX_BUDGET_MONTHS_OFFSET} tháng so với hiện tại`,
  }
);

const updateBudgetSchema = budgetFields
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Cần ít nhất một trường để cập nhật');

type BudgetError = { status: number; code: string; message: string; details?: Record<string, string> };

async function touchAndVerifyExpenseCategory(
  userId: string,
  categoryId: string,
  session: ClientSession | null
): Promise<BudgetError | null> {
  if (!isValidObjectId(categoryId)) {
    return { status: 404, code: 'CATEGORY_NOT_FOUND', message: 'Không tìm thấy danh mục' };
  }
  const cat = await Category.findOneAndUpdate(
    { _id: categoryId, userId },
    { $inc: { lockVersion: 1 } },
    { session, new: false }
  )
    .select('type')
    .lean();

  if (!cat) {
    return {
      status: 404,
      code: 'CATEGORY_NOT_FOUND',
      message: 'Danh mục không thuộc tài khoản của bạn',
    };
  }
  if (cat.type !== 'EXPENSE') {
    return {
      status: 400,
      code: 'INVALID_CATEGORY_TYPE',
      message: 'Ngân sách chỉ áp dụng cho danh mục chi tiêu',
      details: { categoryId: 'Ngân sách chỉ áp dụng cho danh mục chi tiêu' },
    };
  }
  return null;
}

export async function listBudgets(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter: Record<string, unknown> = { userId: req.user!._id };
    if (typeof req.query.month === 'string' && req.query.month.length > 0) {
      if (!isValidMonthString(req.query.month)) {
        sendError(res, 400, 'INVALID_MONTH', 'Tháng phải có định dạng YYYY-MM');
        return;
      }
      filter.month = req.query.month;
    }
    const items = await Budget.find(filter)
      .populate('categoryId', 'name type')
      .sort({ month: -1, createdAt: 1 })
      .lean();
    sendData(res, items);
  } catch (err) {
    next(err);
  }
}

export async function getBudget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }
    const item = await Budget.findOne({ _id: req.params.id, userId: req.user!._id })
      .populate('categoryId', 'name type')
      .lean();
    if (!item) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }
    sendData(res, item);
  } catch (err) {
    next(err);
  }
}

export async function createBudget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createBudgetSchema.parse(req.body);
    const userId = req.user!._id;

    const result = await runWithResourceTransaction(
      [`category:${input.categoryId}`],
      async (session) => {
        const catErr = await touchAndVerifyExpenseCategory(userId, input.categoryId, session);
        if (catErr) return { error: catErr };

        const dup = await Budget.exists({
          userId,
          categoryId: input.categoryId,
          month: input.month,
        }).session(session);
        if (dup) {
          return {
            error: {
              status: 409,
              code: 'BUDGET_DUPLICATE',
              message: 'Danh mục này đã có hạn mức trong tháng đã chọn',
              details: { categoryId: 'Danh mục này đã có hạn mức trong tháng đã chọn' },
            } as BudgetError,
          };
        }

        const [created] = await Budget.create(
          [
            {
              userId,
              categoryId: input.categoryId,
              month: input.month,
              limit: input.limit,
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

    const populated = await Budget.findById(result.id)
      .populate('categoryId', 'name type')
      .lean();

    emitUserChanged(userId, 'budget');
    sendData(res, populated, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateBudget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }
    const input = updateBudgetSchema.parse(req.body);
    const userId = req.user!._id;

    const existingPreview = await Budget.findOne({ _id: req.params.id, userId })
      .select('categoryId')
      .lean();
    if (!existingPreview) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }

    const lockKeys = [`budget:${req.params.id}`, `category:${String(existingPreview.categoryId)}`];
    if (input.categoryId) lockKeys.push(`category:${input.categoryId}`);

    const result = await runWithResourceTransaction(lockKeys, async (session) => {
      const existing = await Budget.findOne({ _id: req.params.id, userId }).session(session);
      if (!existing) {
        return {
          error: { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy ngân sách' } as BudgetError,
        };
      }

      const nextCategoryId = input.categoryId ?? String(existing.categoryId);
      const nextMonth = input.month ?? existing.month;

      if (input.month !== undefined && !isWithinBudgetMonthRange(nextMonth)) {
        return {
          error: {
            status: 400,
            code: 'VALIDATION_ERROR',
            message: `Tháng áp dụng chỉ cho phép trong khoảng ±${MAX_BUDGET_MONTHS_OFFSET} tháng so với hiện tại`,
            details: {
              month: `Tháng áp dụng chỉ cho phép trong khoảng ±${MAX_BUDGET_MONTHS_OFFSET} tháng so với hiện tại`,
            },
          } as BudgetError,
        };
      }

      const catErr = await touchAndVerifyExpenseCategory(userId, nextCategoryId, session);
      if (catErr) return { error: catErr };

      if (nextCategoryId !== String(existing.categoryId) || nextMonth !== existing.month) {
        const dup = await Budget.exists({
          userId,
          categoryId: nextCategoryId,
          month: nextMonth,
          _id: { $ne: existing._id },
        }).session(session);
        if (dup) {
          return {
            error: {
              status: 409,
              code: 'BUDGET_DUPLICATE',
              message: 'Danh mục này đã có hạn mức trong tháng đã chọn',
              details: { categoryId: 'Danh mục này đã có hạn mức trong tháng đã chọn' },
            } as BudgetError,
          };
        }
      }

      existing.categoryId = nextCategoryId as unknown as typeof existing.categoryId;
      existing.month = nextMonth;
      if (input.limit !== undefined) existing.limit = input.limit;
      await existing.save(session ? { session } : undefined);
      return { id: existing._id };
    });

    if ('error' in result && result.error) {
      sendError(res, result.error.status, result.error.code, result.error.message, result.error.details);
      return;
    }

    const populated = await Budget.findById(result.id)
      .populate('categoryId', 'name type')
      .lean();

    emitUserChanged(userId, 'budget');
    sendData(res, populated);
  } catch (err) {
    next(err);
  }
}

export async function deleteBudget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }
    const deleted = await Budget.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!._id,
    }).lean();
    if (!deleted) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy ngân sách');
      return;
    }
    emitUserChanged(req.user!._id, 'budget');
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
