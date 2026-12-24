import { test, expect } from '@playwright/test';
import { register } from './account';

test('First expense needs a wallet and category but no budget', async ({ page }) => {
  await register(page.request);
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Tạo ví đầu tiên' }).click();
  await expect(page).toHaveURL(/tab=wallets/);
  const wallet = await page.request.post('/api/wallets', {
    data: { name: 'Cash', initialBalance: 100000 },
  });
  expect(wallet.status()).toBe(201);
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Tạo danh mục' }).click();
  await expect(page).toHaveURL(/tab=categories/);
  const category = await page.request.post('/api/categories', {
    data: { name: 'Food', type: 'EXPENSE' },
  });
  expect(category.status()).toBe(201);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Thêm giao dịch đầu tiên' }).click();
  await page.selectOption('#tx-walletId', (await wallet.json()).data._id);
  await page.selectOption('#tx-categoryId', (await category.json()).data._id);
  await page.fill('#tx-amount', '30000');
  await page.locator('form:has(#tx-amount) button[type=submit]').click();
  await expect(page.getByTestId('kpi-balance')).toContainText('70.000');
  await page.reload();
  await expect(page.getByTestId('kpi-balance')).toContainText('70.000');
  expect((await (await page.request.get('/api/budgets')).json()).data).toEqual([]);
});
