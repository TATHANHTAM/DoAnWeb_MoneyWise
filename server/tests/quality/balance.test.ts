import { expect, it } from 'vitest';
import { ledger } from './setup';

it('Monthly totals exclude earlier income while balance includes all wallets', async () => {
  const a = await ledger();
  const walletId = await a.add('wallets', { name: 'Bank', initialBalance: 50000 });
  const categoryId = await a.add('categories', { name: 'Salary', type: 'INCOME' });
  const date = (+a.month.slice(0, 4) - 1) + '-12-01';
  await a.add('transactions', { walletId, categoryId, type: 'INCOME', date, amount: 20000 });
  await a.add('transactions', { ...a.expense, amount: 180000 });
  const summary = await a.api.get('/api/summary?month=' + a.month).expect(200);
  expect(summary.body.data).toMatchObject({ balance: -10000, income: 0, expense: 180000 });
  const prior = await a.api.get('/api/summary?month=' + date.slice(0, 7)).expect(200);
  expect(prior.body.data).toMatchObject({ balance: -10000, income: 20000, expense: 0 });
});
