import { test, expect } from '@playwright/test';

test('Theme persists on reload and can return to light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await page.getByRole('button', { name: 'Chuyển sang chế độ tối' }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Chuyển sang chế độ sáng' }).click();
  await expect(html).not.toHaveClass(/dark/);
});
