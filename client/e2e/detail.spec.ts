import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Full detail opened from quick view retains expense filter on return', async ({ page }) => {
  const { month } = await finance(page);
  await page.goto('/transactions?month=' + month + '&type=EXPENSE');
  await page.locator('a[href*="/transactions/"]:visible').first().click();
  await page.getByText('Mở trang đầy đủ').click();
  await page.locator('main a[href^="/transactions"]:visible').first().click();
  await expect(page.locator('#tx-filter-type')).toHaveValue('EXPENSE');
  await expect(page.locator('#tx-filter-month')).toHaveValue(month);
});
