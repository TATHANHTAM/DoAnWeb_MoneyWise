import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Delayed summary cannot replace current income', async ({ page }) => {
  const { previous, month } = await finance(page);
  let intercepted = false;
  await page.route('**/api/summary?month=' + previous, async route => {
    const response = await route.fetch();
    intercepted = true;
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.fulfill({ response });
  });
  await page.goto('/dashboard');
  await page.fill('#dash-month', previous);
  await expect.poll(() => intercepted).toBe(true);
  await page.waitForTimeout(200);
  await page.fill('#dash-month', month);
  await page.waitForTimeout(1400);
  await expect(page.locator('#dash-month')).toHaveValue(month);
  await expect(page.getByTestId('kpi-income')).toContainText('500.000');
  await expect(page.getByTestId('budget-item-Food')).toContainText('80%');
});
