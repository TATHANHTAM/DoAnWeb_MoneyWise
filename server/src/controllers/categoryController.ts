import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { Budget } from '../models/Budget';
import { Category } from '../models/Category';
import { Transaction } from '../models/Transaction';
import { emitUserChanged } from '../services/events';
import { runWithResourceTransaction } from '../services/integrity';
import { isValidObjectId, sendData, sendError } from '../middleware/response';

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên danh mục không được trống')
    .max(60, 'Tên danh mục tối đa 60 ký tự'),
  type: z.enum(['INCOME', 'EXPENSE'], { message: 'Loại danh mục phải là INCOME hoặc EXPENSE' }),
});

const updateCategorySchema = createCategorySchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Cần ít nhất một trường để cập nhật');

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter: Record<string, unknown> = { userId: req.user!._id };
    if (req.query.type === 'INCOME' || req.query.type === 'EXPENSE') {
      filter.type = req.query.type;
    }
    const categories = await Category.find(filter).sort({ type: 1, name: 1 }).lean();
    sendData(res, categories);
  } catch (err) {
    next(err);
  }
}

export async function getCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy danh mục');
      return;
    }
    const category = await Category.findOne({ _id: req.params.id, userId: req.user!._id }).lean();
    if (!category) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy danh mục');
      return;
    }
    sendData(res, category);
  } catch (err) {
    next(err);
  }
}

export async function createCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createCategorySchema.parse(req.body);
    const dup = await Category.exists({
      userId: req.user!._id,
      type: input.type,
      name: input.name,
    });
    if (dup) {
      sendError(res, 409, 'CATEGORY_DUPLICATE', 'Danh mục cùng loại đã tồn tại');
      return;
    }
    const category = await Category.create({
      userId: req.user!._id,
      name: input.name,
      type: input.type,
    });
    emitUserChanged(req.user!._id, 'category');
    sendData(res, category, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy danh mục');
      return;
    }
    const input = updateCategorySchema.parse(req.body);
    const userId = req.user!._id;
    const categoryId = req.params.id;

    const result = await runWithResourceTransaction(
      [`category:${categoryId}`],
      async (session) => {
        const existing = await Category.findOneAndUpdate(
          { _id: categoryId, userId },
          { $inc: { lockVersion: 1 } },
          { session, new: true }
        );
        if (!existing) {
          return {
            error: { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy danh mục' },
          };
        }

        const nextType = input.type ?? existing.type;
        const nextName = input.name ?? existing.name;

        if (nextType !== existing.type) {
          const [hasTx, hasBudget] = await Promise.all([
            Transaction.exists({ userId, categoryId: existing._id }).session(session),
            Budget.exists({ userId, categoryId: existing._id }).session(session),
          ]);
          if (hasTx || hasBudget) {
            return {
              error: {
                status: 409,
                code: 'CATEGORY_IN_USE',
                message: 'Không thể đổi loại danh mục đang được sử dụng',
              },
            };
          }
        }

        if (nextType !== existing.type || nextName !== existing.name) {
          const dup = await Category.exists({
            userId,
            type: nextType,
            name: nextName,
            _id: { $ne: existing._id },
          }).session(session);
          if (dup) {
            return {
              error: {
                status: 409,
                code: 'CATEGORY_DUPLICATE',
                message: 'Danh mục cùng loại đã tồn tại',
              },
            };
          }
        }

        existing.name = nextName;
        existing.type = nextType;
        await existing.save(session ? { session } : undefined);
        return { data: existing };
      }
    );

    if ('error' in result && result.error) {
      sendError(res, result.error.status, result.error.code, result.error.message);
      return;
    }

    emitUserChanged(userId, 'category');
    sendData(res, result.data);
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) {
      sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy danh mục');
      return;
    }
    const userId = req.user!._id;
    const categoryId = req.params.id;

    const result = await runWithResourceTransaction(
      [`category:${categoryId}`],
      async (session) => {
        const category = await Category.findOneAndUpdate(
          { _id: categoryId, userId },
          { $inc: { lockVersion: 1 } },
          { session, new: false }
        )
          .select('_id')
          .lean();

        if (!category) {
          return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy danh mục' };
        }

        const [hasTx, hasBudget] = await Promise.all([
          Transaction.exists({ userId, categoryId: category._id }).session(session),
          Budget.exists({ userId, categoryId: category._id }).session(session),
        ]);
        if (hasTx || hasBudget) {
          return {
            status: 409,
            code: 'CATEGORY_IN_USE',
            message: 'Không thể xóa danh mục đang có giao dịch hoặc ngân sách',
          };
        }

        await Category.deleteOne({ _id: category._id, userId }, session ? { session } : undefined);
        return null;
      }
    );

    if (result) {
      sendError(res, result.status, result.code, result.message);
      return;
    }

    emitUserChanged(userId, 'category');
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
