import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Budget deep link selects the right tab and invalid tabs fall back', async ({ page }) => {
  const { month } = await finance(page);
  await page.goto('/dashboard');
  await page.getByText('Chỉnh hạn mức').first().click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('Ngân sách');
  expect(new URL(page.url()).searchParams.get('month')).toBe(month);
  await page.goto('/settings?tab=unknown');
  await expect(page.getByRole('tab', { selected: true })).toContainText('Ví tiền');
});
