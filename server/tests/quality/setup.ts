import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll } from 'vitest';
import { createApp } from '../../src/app';
import { connectDb, disconnectDb } from '../../src/db';
import { User } from '../../src/models/User';
import { Wallet } from '../../src/models/Wallet';
import { Category } from '../../src/models/Category';
import { Transaction } from '../../src/models/Transaction';
import { Budget } from '../../src/models/Budget';
import { getVietnamToday } from '../../src/services/date';

let db: MongoMemoryReplSet;
export const app = createApp();
beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = randomUUID();
  process.env.JWT_REFRESH_SECRET = randomUUID();
  db = await MongoMemoryReplSet.create({ replSet: { count: 1, dbName: 'moneywise' } });
  await connectDb(db.getUri('moneywise'));
  await Promise.all([User.init(), Wallet.init(), Category.init(), Transaction.init(), Budget.init()]);
});
afterAll(async () => {
  await disconnectDb();
  if (db) await db.stop();
});

export async function account(admin = false) {
  const api = request.agent(app);
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() };
  const res = await api.post('/api/auth/register').send({ ...credentials, name: 'QA' }).expect(201);
  const user = res.body.data.user;
  if (admin) {
    await User.updateOne({ _id: user._id }, { role: 'ADMIN' });
    await api.post('/api/auth/login').send(credentials).expect(200);
  }
  async function add(resource: string, body: Record<string, unknown>): Promise<string> {
    const saved = await api.post('/api/' + resource).send(body).expect(201);
    return saved.body.data._id;
  }
  return { api, add, user, credentials };
}

export async function ledger() {
  const owner = await account();
  const walletId = await owner.add('wallets', { name: 'Cash', initialBalance: 100000 });
  const categoryId = await owner.add('categories', { name: 'Food', type: 'EXPENSE' });
  const date = getVietnamToday();
  const month = date.slice(0, 7);
  const expense = { date, walletId, categoryId, type: 'EXPENSE', amount: 30000 };
  return { ...owner, expense, month, walletId, categoryId };
}
