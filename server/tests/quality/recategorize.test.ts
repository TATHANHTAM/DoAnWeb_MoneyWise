import { expect, it } from 'vitest';
import { ledger } from './setup';

it('Changing expense category transfers spending and updates delete constraints', async () => {
  const a = await ledger();
  const next = await a.add('categories', { name: 'Travel', type: 'EXPENSE' });
  const id = await a.add('transactions', a.expense);
  await a.api.delete('/api/categories/' + a.categoryId).expect(409);
  await a.api.patch('/api/transactions/' + id).send({ categoryId: next }).expect(200);
  const summary = await a.api.get('/api/summary?month=' + a.month).expect(200);
  expect(summary.body.data.byCategory).toHaveLength(1);
  expect(summary.body.data.byCategory[0]).toMatchObject({ categoryId: next, total: 30000 });
  await a.api.delete('/api/categories/' + a.categoryId).expect(204);
  await a.api.delete('/api/categories/' + next).expect(409);
});
