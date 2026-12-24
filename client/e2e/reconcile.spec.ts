import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Dashboard reconciles create, edit and delete from another client', async ({ page }) => {
  const { expense, create } = await finance(page);
  await page.goto('/dashboard');
  async function check(balance: string, percent: string) {
    await expect(page.getByTestId('kpi-balance')).toContainText(balance);
    await expect(page.getByTestId('budget-item-Food')).toContainText(percent);
  }
  await check('1.420.000', '80%');
  await expect(page.getByText('Đã kết nối').first()).toBeVisible();
  const id = await create('transactions', { ...expense, amount: 30000 });
  await check('1.390.000', '110%');
  const path = '/api/transactions/' + id;
  expect((await page.request.patch(path, { data: { amount: 20000 } })).status()).toBe(200);
  await check('1.400.000', '100%');
  expect((await page.request.delete(path)).status()).toBe(204);
  await check('1.420.000', '80%');
});
