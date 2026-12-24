import { expect, type Page } from '@playwright/test';
import { register } from './account';

export async function finance(page: Page) {
  await register(page.request);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const month = date.slice(0, 7);
  const previous = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 2, 1))
    .toISOString().slice(0, 7);
  async function create(path: string, data: Record<string, unknown>): Promise<string> {
    const res = await page.request.post('/api/' + path, { data });
    expect(res.status()).toBe(201);
    return (await res.json()).data._id;
  }
  const walletId = await create('wallets', { name: 'Cash', initialBalance: 1000000 });
  const categoryId = await create('categories', { name: 'Food', type: 'EXPENSE' });
  const income = await create('categories', { name: 'Salary', type: 'INCOME' });
  const expense = { walletId, categoryId, type: 'EXPENSE', date, amount: 80000 };
  await create('transactions', { ...expense, type: 'INCOME', categoryId: income, amount: 500000 });
  await create('transactions', expense);
  await create('budgets', { categoryId, month, limit: 100000 });
  return { month, previous, expense, create };
}
