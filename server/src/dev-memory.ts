import crypto from 'crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from './app';
import { connectDb, disconnectDb } from './db';
import { Budget } from './models/Budget';
import { Category } from './models/Category';
import { Transaction } from './models/Transaction';
import { User } from './models/User';
import { Wallet } from './models/Wallet';
import { seedDatabase } from './seed';
import { resetTransactionSupportCache } from './services/integrity';

async function main() {
  process.env.NODE_ENV = process.env.NODE_ENV || 'development';
  process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET || crypto.randomBytes(32).toString('hex');
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET || crypto.randomBytes(32).toString('hex');

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, dbName: 'moneywise' },
  });
  const uri = replSet.getUri('moneywise');
  resetTransactionSupportCache();
  await connectDb(uri);

  // Ensure collections and unique indexes exist before starting any multi-document transaction
  await Promise.all([
    User.init(),
    Wallet.init(),
    Category.init(),
    Transaction.init(),
    Budget.init(),
  ]);

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123456';
  const userPassword = process.env.SEED_USER_PASSWORD || 'Demo@123456';
  await seedDatabase({ adminPassword, userPassword });

  const port = Number(process.env.PORT) || 5000;
  const app = createApp();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(
      `MoneyWise API (in-memory replica set DB: moneywise) listening on http://localhost:${port}`
    );
    console.log(
      'Seeded accounts ready: admin@moneywise.local, demo@moneywise.local, other@moneywise.local'
    );
  });

  const shutdown = async () => {
    server.close();
    await disconnectDb();
    await replSet.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('dev:memory failed:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
