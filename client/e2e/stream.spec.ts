import { test, expect } from '@playwright/test';
import { register } from './account';
import { finance } from './finance';

test('SSE updates sibling tabs once and isolates a second user', async ({ page, browser, baseURL }) => {
  const { create, expense } = await finance(page);
  const sibling = await page.context().newPage();
  const other = await browser.newContext({ baseURL });
  try {
    await register(other.request);
    const outsider = await other.newPage();
    const tabs = [page, sibling, outsider];
    const streamChecks: boolean[] = [];
    const navigations = [0, 0, 0];
    await Promise.all(tabs.map(async (tab, index) => {
      tab.on('request', req => {
        const url = new URL(req.url());
        if (url.pathname === '/api/events') streamChecks.push(!url.search && !!req.headers().authorization?.startsWith('Bearer '));
        if (req.isNavigationRequest()) navigations[index]++;
      });
      await tab.goto('/dashboard');
      await expect(tab.getByText('Đã kết nối').first()).toBeVisible();
    }));
    await create('transactions', { ...expense, amount: 30000 });
    for (const tab of [page, sibling]) {
      await expect(tab.getByTestId('kpi-balance')).toContainText('1.390.000');
    }
    await expect(outsider.getByTestId('kpi-balance')).toHaveText(/^0\s*đ$/);
    expect(navigations).toEqual([1, 1, 1]);
    expect(streamChecks).toEqual([true, true, true]);
  } finally {
    await other.close();
  }
});
