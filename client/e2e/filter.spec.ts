import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Expense filter is reversible without reload', async ({ page }) => {
  await finance(page);
  await page.goto('/transactions');
  const rows = page.locator('tbody tr:visible');
  await expect(rows).toHaveCount(2);
  await page.selectOption('#tx-filter-type', 'EXPENSE');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Food');
  await page.selectOption('#tx-filter-type', 'ALL');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('tbody:visible')).toContainText('Salary');
});
