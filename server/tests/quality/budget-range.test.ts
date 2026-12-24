import { expect, it } from 'vitest';
import { ledger } from './setup';

it('Partial budget edits accept both 12-month limits and reject 13 months', async () => {
  const a = await ledger();
  const [year, month] = a.month.split('-').map(Number);
  const shift = (offset: number) => new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
  const id = await a.add('budgets', { month: shift(-12), limit: 100000, categoryId: a.categoryId });
  const path = '/api/budgets/' + id;
  await a.api.patch(path).send({ month: shift(12) }).expect(200);
  for (const offset of [-13, 13]) {
    await a.api.patch(path).send({ month: shift(offset), limit: 200000 }).expect(400);
  }
  expect((await a.api.get(path)).body.data).toMatchObject({ month: shift(12), limit: 100000 });
});
