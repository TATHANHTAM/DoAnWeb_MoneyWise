import { test, expect } from '@playwright/test';
import { finance } from './finance';

test('Offline reload uses SW calculator and stores no private routes', async ({ page, context }) => {
  await finance(page);
  await page.goto('/dashboard');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  const unsafe = await page.evaluate(async () => {
    const paths: string[] = [];
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      for (const r of await cache.keys()) paths.push(new URL(r.url).pathname);
    }
    return paths.filter(url => /^\/(api|transactions|dashboard|settings|admin)(\/|$)/.test(url));
  });
  expect(unsafe).toEqual([]);
  await context.setOffline(true);
  try {
    const response = await page.reload();
    expect(response?.fromServiceWorker()).toBe(true);
    await page.fill('#limit', '100000');
    await page.fill('#spent', '70000');
    await expect(page.locator('#remaining')).toContainText('30.000');
    await page.fill('#spent', '80000');
    await expect(page.locator('#remaining')).toContainText('20.000');
  } finally {
    await context.setOffline(false);
  }
});
