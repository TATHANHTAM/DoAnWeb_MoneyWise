import { test, expect } from '@playwright/test';
import { register } from './account';

test('Two contexts keep independent sessions and wallets', async ({ browser, baseURL, page }) => {
  const other = await browser.newContext({ baseURL });
  try {
    const a = page.request;
    const b = other.request;
    const owner = await register(a);
    expect((await b.get('/api/auth/me')).status()).toBe(401);
    const second = await register(b);
    expect(second).not.toBe(owner);
    const saved = await a.post('/api/wallets', { data: { name: 'Cash', initialBalance: 0 } });
    expect(saved.status()).toBe(201);
    const id = (await saved.json()).data._id;
    expect((await b.get('/api/wallets/' + id)).status()).toBe(404);
    expect((await (await b.get('/api/wallets')).json()).data).toEqual([]);
    await b.post('/api/auth/logout');
    expect((await (await a.get('/api/auth/me')).json()).data.user.email).toBe(owner);
  } finally {
    await other.close();
  }
});
