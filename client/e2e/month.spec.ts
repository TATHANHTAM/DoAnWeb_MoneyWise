import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Dashboard passes selected month to ledger and reload', async ({ page }) => {
  const { previous } = await finance(page);
  await page.goto('/dashboard');
  await page.fill('#dash-month', previous);
  await expect(page.getByTestId('kpi-income')).toHaveText(/^0\s*đ$/);
  await page.getByText('Xem tất cả').first().click();
  await expect(page.locator('#tx-filter-month')).toHaveValue(previous);
  await page.reload();
  await expect(page.locator('#tx-filter-month')).toHaveValue(previous);
});
