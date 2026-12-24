import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Default month persists via Server Action while URL has priority', async ({ page }) => {
  const { previous, month } = await finance(page);
  await page.goto('/settings');
  const input = page.locator('#default-month-input');
  if (!(await input.isVisible())) await page.locator('summary').first().click();
  await input.fill(previous);
  const saved = page.waitForResponse(r => r.request().method() === 'POST' &&
    !!r.request().headers()['next-action'] && new URL(r.url()).pathname === '/settings');
  await page.locator('form:has(#default-month-input) button').click();
  expect((await saved).ok()).toBe(true);
  await page.goto('/dashboard?month=' + month);
  await expect(page.locator('#dash-month')).toHaveValue(month);
  await page.goto('/dashboard');
  await page.reload();
  await expect(page.locator('#dash-month')).toHaveValue(previous);
});
