import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Large balances and ledger controls fit mobile, tablet and desktop', async ({ page }) => {
  const { create } = await finance(page);
  await create('wallets', { name: 'Savings', initialBalance: 123456789012345 });
  for (const route of ['/dashboard', '/transactions']) {
    await page.goto(route);
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(async () => { await document.fonts.ready; });
      if (route === '/dashboard') {
        await expect(page.getByTestId('kpi-balance')).toContainText('123.456.790.432.345');
      } else {
        await expect(page.locator('[aria-label="Sửa giao dịch"]:visible')).toHaveCount(2);
        if (width < 1024) await expect(page.locator('table:visible')).toHaveCount(0);
      }
      await expect.poll(() => page.evaluate(() => {
        const root = document.documentElement;
        const boxes = Array.from(document.querySelectorAll('table,[data-testid^="kpi-"]'));
        return Math.max(root.scrollWidth - innerWidth, ...boxes.filter(el => el.clientWidth)
          .map(el => el.scrollWidth - (el.matches('table') ? el.parentElement! : el).clientWidth));
      })).toBeLessThanOrEqual(1);
    }
  }
});
