import { expect, it } from 'vitest';
import { ledger } from './setup';

it('Finance writes require references belonging to the same account', async () => {
  const a = await ledger();
  const b = await ledger();
  const id = await a.add('transactions', a.expense);
  for (const patch of [{ walletId: b.walletId }, { categoryId: b.categoryId }]) {
    await a.api.post('/api/transactions').send({ ...a.expense, ...patch }).expect(404);
    await a.api.patch('/api/transactions/' + id).send(patch).expect(404);
  }
  await a.api.post('/api/budgets').send({ categoryId: b.categoryId, month: a.month, limit: 100000 }).expect(404);
  const rows = (await a.api.get('/api/transactions')).body.data;
  expect(rows).toHaveLength(1);
  expect(rows[0].walletId._id).toBe(a.walletId);
  expect(rows[0].categoryId._id).toBe(a.categoryId);
});
