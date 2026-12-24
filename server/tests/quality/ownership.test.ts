import { expect, it } from 'vitest';
import { account, ledger } from './setup';

it('Owner data survives denied reads, edits and deletes', async () => {
  const a = await ledger();
  const b = await account();
  const budget = await a.add('budgets', { categoryId: a.categoryId, month: a.month, limit: 100000 });
  for (const [resource, patch] of [
    ['wallets/' + a.walletId, { name: 'Other' }],
    ['categories/' + a.categoryId, { name: 'Other' }],
    ['budgets/' + budget, { limit: 200000 }],
  ] as const) {
    const path = '/api/' + resource;
    const original = await a.api.get(path).expect(200);
    await b.api.get(path).expect(404);
    await b.api.patch(path).send(patch).expect(404);
    await b.api.delete(path).expect(404);
    expect((await a.api.get(path)).body.data).toEqual(original.body.data);
  }
});
