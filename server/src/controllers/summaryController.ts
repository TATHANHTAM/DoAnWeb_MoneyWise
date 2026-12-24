import type { NextFunction, Request, Response } from 'express';
import { getVietnamCurrentMonth, isValidMonthString } from '../services/date';
import { getUserSummary } from '../services/summary';
import { sendData, sendError } from '../middleware/response';

export async function getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const month =
      typeof req.query.month === 'string' && req.query.month.length > 0
        ? req.query.month
        : getVietnamCurrentMonth();

    if (!isValidMonthString(month)) {
      sendError(res, 400, 'INVALID_MONTH', 'Tháng phải có định dạng YYYY-MM');
      return;
    }

    const summary = await getUserSummary(req.user!._id, month);
    sendData(res, summary);
  } catch (err) {
    next(err);
  }
}
