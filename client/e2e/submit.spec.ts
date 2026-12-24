import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Double activation of quick add saves only one expense', async ({ page }) => {
  const { expense } = await finance(page);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).first().click();
  await page.selectOption('#tx-walletId', expense.walletId);
  await page.selectOption('#tx-categoryId', expense.categoryId);
  await page.fill('#tx-amount', '30000');
  await page.locator('form:has(#tx-amount) button[type=submit]').dblclick();
  await expect(page.getByTestId('kpi-balance')).toContainText('1.390.000');
  const res = await page.request.get('/api/transactions');
  expect((await res.json()).data).toHaveLength(3);
});
