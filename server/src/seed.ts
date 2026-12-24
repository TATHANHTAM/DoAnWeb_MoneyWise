import bcrypt from 'bcryptjs';
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from './db';
import { Budget } from './models/Budget';
import { Category } from './models/Category';
import { Transaction } from './models/Transaction';
import { User } from './models/User';
import { Wallet } from './models/Wallet';
import { getVietnamCurrentMonth, getVietnamToday } from './services/date';

interface SeedOptions {
  adminPassword: string;
  userPassword: string;
  otherUserPassword?: string;
}

export async function seedDatabase(options: SeedOptions): Promise<void> {
  if (mongoose.connection.name !== 'moneywise') {
    throw new Error(
      `Refusing to seed database "${mongoose.connection.name}". Only "moneywise" is allowed.`
    );
  }

  const month = getVietnamCurrentMonth();
  const today = getVietnamToday();

  const [adminHash, userHash, otherHash] = await Promise.all([
    bcrypt.hash(options.adminPassword, 10),
    bcrypt.hash(options.userPassword, 10),
    bcrypt.hash(options.otherUserPassword ?? options.userPassword, 10),
  ]);

  await User.findOneAndUpdate(
    { email: 'admin@moneywise.local' },
    {
      $setOnInsert: {
        name: 'Quản trị MoneyWise',
        email: 'admin@moneywise.local',
        passwordHash: adminHash,
        role: 'ADMIN',
        isActive: true,
        refreshHash: null,
        refreshExpiresAt: null,
      },
    },
    { upsert: true, new: true }
  );

  const demoUser = await User.findOneAndUpdate(
    { email: 'demo@moneywise.local' },
    {
      $setOnInsert: {
        name: 'Thành viên Demo',
        email: 'demo@moneywise.local',
        passwordHash: userHash,
        role: 'USER',
        isActive: true,
        refreshHash: null,
        refreshExpiresAt: null,
      },
    },
    { upsert: true, new: true }
  );

  const otherUser = await User.findOneAndUpdate(
    { email: 'other@moneywise.local' },
    {
      $setOnInsert: {
        name: 'Tài khoản Phụ',
        email: 'other@moneywise.local',
        passwordHash: otherHash,
        role: 'USER',
        isActive: true,
        refreshHash: null,
        refreshExpiresAt: null,
      },
    },
    { upsert: true, new: true }
  );

  // Demo balance is 1,420,000 VND with 80% of the food budget spent.
  const demoWallet = await Wallet.findOneAndUpdate(
    { userId: demoUser._id, name: 'Ví tiền mặt' },
    { $setOnInsert: { userId: demoUser._id, name: 'Ví tiền mặt', initialBalance: 1000000 } },
    { upsert: true, new: true }
  );

  const incomeCat = await Category.findOneAndUpdate(
    { userId: demoUser._id, type: 'INCOME', name: 'Lương' },
    { $setOnInsert: { userId: demoUser._id, type: 'INCOME', name: 'Lương' } },
    { upsert: true, new: true }
  );

  const foodCat = await Category.findOneAndUpdate(
    { userId: demoUser._id, type: 'EXPENSE', name: 'Ăn uống' },
    { $setOnInsert: { userId: demoUser._id, type: 'EXPENSE', name: 'Ăn uống' } },
    { upsert: true, new: true }
  );

  await Category.findOneAndUpdate(
    { userId: demoUser._id, type: 'EXPENSE', name: 'Đi lại' },
    { $setOnInsert: { userId: demoUser._id, type: 'EXPENSE', name: 'Đi lại' } },
    { upsert: true, new: true }
  );

  const existingDemoTxCount = await Transaction.countDocuments({ userId: demoUser._id });
  if (existingDemoTxCount === 0) {
    await Transaction.create([
      {
        userId: demoUser._id,
        walletId: demoWallet._id,
        categoryId: incomeCat._id,
        type: 'INCOME',
        amount: 500000,
        date: today,
        note: 'Thu nhập mẫu',
      },
      {
        userId: demoUser._id,
        walletId: demoWallet._id,
        categoryId: foodCat._id,
        type: 'EXPENSE',
        amount: 80000,
        date: today,
        note: 'Ăn uống mẫu',
      },
    ]);
  }

  await Budget.findOneAndUpdate(
    { userId: demoUser._id, categoryId: foodCat._id, month },
    {
      $setOnInsert: {
        userId: demoUser._id,
        categoryId: foodCat._id,
        month,
        limit: 100000,
      },
    },
    { upsert: true, new: true }
  );

  // Separate user dataset for ownership isolation testing
  const otherWallet = await Wallet.findOneAndUpdate(
    { userId: otherUser._id, name: 'Ví phụ' },
    { $setOnInsert: { userId: otherUser._id, name: 'Ví phụ', initialBalance: 500000 } },
    { upsert: true, new: true }
  );

  const otherCat = await Category.findOneAndUpdate(
    { userId: otherUser._id, type: 'EXPENSE', name: 'Mua sắm' },
    { $setOnInsert: { userId: otherUser._id, type: 'EXPENSE', name: 'Mua sắm' } },
    { upsert: true, new: true }
  );

  const otherTxCount = await Transaction.countDocuments({ userId: otherUser._id });
  if (otherTxCount === 0) {
    await Transaction.create({
      userId: otherUser._id,
      walletId: otherWallet._id,
      categoryId: otherCat._id,
      type: 'EXPENSE',
      amount: 50000,
      date: today,
      note: 'Giao dịch riêng của tài khoản phụ',
    });
  }
}

async function runCli() {
  const uri = process.env.MONGODB_URI;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const userPassword = process.env.SEED_USER_PASSWORD;

  if (!uri || !adminPassword || !userPassword) {
    console.error('Missing MONGODB_URI, SEED_ADMIN_PASSWORD, or SEED_USER_PASSWORD.');
    process.exit(1);
  }

  await connectDb(uri);
  await seedDatabase({ adminPassword, userPassword });
  console.log('Seed completed idempotently for database moneywise.');
  await disconnectDb();
}

if (require.main === module) {
  runCli().catch(async (err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : 'unknown');
    await disconnectDb();
    process.exit(1);
  });
}
