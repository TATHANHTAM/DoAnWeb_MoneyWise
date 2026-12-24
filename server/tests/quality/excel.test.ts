import ExcelJS from 'exceljs';
import { it, expect } from 'vitest';
import { ledger } from './setup';

it('Excel limits rows by owner and month, escapes names and keeps all-time balance', async () => {
  const a = await ledger();
  const b = await ledger();
  await b.add('transactions', b.expense);
  const walletId = await a.add('wallets', { name: '+Cash', initialBalance: 0 });
  const categoryId = await a.add('categories', { name: '@Food', type: 'EXPENSE' });
  await a.add('transactions', { ...a.expense, walletId, categoryId, note: '=1+1' });
  await a.add('transactions', { ...a.expense, date: (Number(a.month.slice(0, 4)) - 1) + '-12-01' });
  const res = await a.api.get('/api/reports/excel?month=' + a.month).buffer(true)
    .parse((r, done) => {
      const chunks: Buffer[] = [];
      r.on('data', chunk => chunks.push(chunk));
      r.on('end', () => done(null, Buffer.concat(chunks)));
    }).expect(200);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(res.body);
  const sheet = book.worksheets[0];
  expect(sheet.rowCount).toBe(9);
  expect(sheet.getCell('B2').value).toBe(a.month);
  expect(sheet.getCell('B3').value).toContain(a.user.email);
  expect(sheet.getCell('B6').value).toBe(40000);
  expect(sheet.getCell('B9').value).toBe("'+Cash");
  expect(sheet.getCell('C9').value).toBe("'@Food");
  expect(sheet.getCell('E9').value).toBe(30000);
  expect(sheet.getCell('F9').value).toBe("'=1+1");
});
