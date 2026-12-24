import { randomUUID } from 'node:crypto';
import { it, expect } from 'vitest';
import { seedDatabase } from '../../src/seed';
import { User } from '../../src/models/User';
import { Wallet } from '../../src/models/Wallet';
import { Category } from '../../src/models/Category';
import { Transaction } from '../../src/models/Transaction';
import { Budget } from '../../src/models/Budget';
import { ledger } from './setup';

it('Repeated seed keeps demo records unique and preserves other accounts', async () => {
  const owner = await ledger();
  await owner.add('transactions', owner.expense);
  const options = { adminPassword: randomUUID(), userPassword: randomUUID() };
  const counts = () => Promise.all([User.countDocuments(), Wallet.countDocuments(),
    Category.countDocuments(), Transaction.countDocuments(), Budget.countDocuments()]);
  await seedDatabase(options);
  const first = await counts();
  expect(first[0]).toBe(4);
  expect(first.every(n => n > 0)).toBe(true);
  await seedDatabase(options);
  expect(await counts()).toEqual(first);
  expect(await Transaction.countDocuments({ userId: owner.user._id })).toBe(1);
});
