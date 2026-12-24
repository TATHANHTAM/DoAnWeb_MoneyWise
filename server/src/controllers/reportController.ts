import ExcelJS from 'exceljs';
import type { NextFunction, Request, Response } from 'express';
import { Transaction } from '../models/Transaction';
import { getVietnamCurrentMonth, isValidMonthString } from '../services/date';
import { getUserSummary } from '../services/summary';
import { sendError } from '../middleware/response';

function safeExcelText(value: string): string {
  // Prevent CSV/Excel formula injection
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export async function exportExcelReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const month =
      typeof req.query.month === 'string' && req.query.month.length > 0
        ? req.query.month
        : getVietnamCurrentMonth();

    if (!isValidMonthString(month)) {
      sendError(res, 400, 'INVALID_MONTH', 'Tháng phải có định dạng YYYY-MM');
      return;
    }

    const user = req.user!;
    const [summary, transactions] = await Promise.all([
      getUserSummary(user._id, month),
      Transaction.find({ userId: user._id, date: { $regex: `^${month}-` } })
        .populate('walletId', 'name')
        .populate('categoryId', 'name type')
        .sort({ date: 1, createdAt: 1 })
        .lean(),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'MoneyWise';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(`Bao cao ${month}`);
    sheet.columns = [
      { header: 'Ngày', key: 'date', width: 14 },
      { header: 'Ví', key: 'wallet', width: 22 },
      { header: 'Danh mục', key: 'category', width: 22 },
      { header: 'Loại', key: 'type', width: 12 },
      { header: 'Số tiền (VND)', key: 'amount', width: 18 },
      { header: 'Ghi chú', key: 'note', width: 34 },
    ];

    // Insert metadata header above the table header
    sheet.spliceRows(1, 0,
      ['Báo cáo thu chi MoneyWise'],
      ['Tháng', month],
      ['Chủ tài khoản', safeExcelText(`${user.name} (${user.email})`)],
      ['Tổng thu (VND)', summary.income],
      ['Tổng chi (VND)', summary.expense],
      ['Số dư hiện tại (VND)', summary.balance],
      []
    );

    const titleCell = sheet.getCell('A1');
    titleCell.font = { bold: true, size: 14, color: { argb: 'FF1E40AF' } };
    sheet.getCell('B4').numFmt = '#,##0';
    sheet.getCell('B5').numFmt = '#,##0';
    sheet.getCell('B6').numFmt = '#,##0';

    const tableHeaderRow = sheet.getRow(8);
    tableHeaderRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    tableHeaderRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E40AF' },
    };

    for (const tx of transactions) {
      const walletName =
        tx.walletId && typeof tx.walletId === 'object' && 'name' in tx.walletId
          ? String(tx.walletId.name)
          : '';
      const categoryName =
        tx.categoryId && typeof tx.categoryId === 'object' && 'name' in tx.categoryId
          ? String(tx.categoryId.name)
          : '';

      const row = sheet.addRow({
        date: tx.date,
        wallet: safeExcelText(walletName),
        category: safeExcelText(categoryName),
        type: tx.type === 'INCOME' ? 'Thu' : 'Chi',
        amount: tx.amount,
        note: safeExcelText(tx.note || ''),
      });
      row.getCell(5).numFmt = '#,##0';
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="moneywise-${month}.xlsx"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
}
