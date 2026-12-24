import { Types } from 'mongoose';
import { Budget } from '../models/Budget';
import { Category, type CategoryType } from '../models/Category';
import { Transaction } from '../models/Transaction';
import { Wallet } from '../models/Wallet';

export type BudgetStatus = 'OK' | 'WARNING' | 'REACHED' | 'EXCEEDED';

export interface SummaryWallet {
  initialBalance: number;
}

export interface SummaryTransaction {
  categoryId: string;
  type: CategoryType;
  amount: number;
  date: string;
}

export interface SummaryCategory {
  _id: string;
  name: string;
  type: CategoryType;
}

export interface SummaryBudget {
  _id: string;
  categoryId: string;
  month: string;
  limit: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  total: number;
  percentage: number;
}

export interface BudgetAlertItem {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  month: string;
  spent: number;
  limit: number;
  percent: number;
  status: BudgetStatus;
}

export interface SummaryResult {
  month: string;
  balance: number;
  income: number;
  expense: number;
  byCategory: CategoryBreakdownItem[];
  budgetProgress: BudgetAlertItem[];
  alerts: BudgetAlertItem[];
}

export function classifyBudgetStatus(spent: number, limit: number): BudgetStatus {
  if (limit <= 0) return 'OK';
  if (spent > limit) return 'EXCEEDED';
  if (spent === limit) return 'REACHED';
  // Integer cross-multiply avoids floating-point drift on 0.8 * limit
  if (spent * 100 >= limit * 80) return 'WARNING';
  return 'OK';
}

export function computeBudgetPercent(spent: number, limit: number): number {
  if (limit <= 0) return 0;
  const raw = Math.round((spent / limit) * 100);
  if (spent < limit) return Math.min(99, raw);
  if (spent === limit) return 100;
  return Math.max(101, raw);
}

function buildSummaryResult(input: {
  month: string;
  balance: number;
  income: number;
  expense: number;
  expenseByCategory: Map<string, number>;
  monthBudgets: SummaryBudget[];
  categories: SummaryCategory[];
}): SummaryResult {
  const { month, balance, income, expense, expenseByCategory, monthBudgets, categories } = input;
  const categoryMap = new Map(categories.map((c) => [c._id, c.name]));

  const byCategory: CategoryBreakdownItem[] = Array.from(expenseByCategory.entries())
    .map(([categoryId, total]) => ({
      categoryId,
      categoryName: categoryMap.get(categoryId) ?? 'Khác',
      total,
      percentage: expense > 0 ? Math.round((total / expense) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const budgetProgress: BudgetAlertItem[] = monthBudgets
    .map((b) => {
      const spent = expenseByCategory.get(b.categoryId) ?? 0;
      const percent = computeBudgetPercent(spent, b.limit);
      return {
        budgetId: b._id,
        categoryId: b.categoryId,
        categoryName: categoryMap.get(b.categoryId) ?? 'Khác',
        month: b.month,
        spent,
        limit: b.limit,
        percent,
        status: classifyBudgetStatus(spent, b.limit),
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const alerts = budgetProgress.filter((item) => item.status !== 'OK');

  return {
    month,
    balance,
    income,
    expense,
    byCategory,
    budgetProgress,
    alerts,
  };
}

export function calculateSummary(input: {
  month: string;
  wallets: SummaryWallet[];
  allTransactions: SummaryTransaction[];
  monthBudgets: SummaryBudget[];
  categories: SummaryCategory[];
}): SummaryResult {
  const { month, wallets, allTransactions, monthBudgets, categories } = input;

  let balance = wallets.reduce((acc, w) => acc + w.initialBalance, 0);
  let income = 0;
  let expense = 0;
  const expenseByCategory = new Map<string, number>();

  for (const tx of allTransactions) {
    if (tx.type === 'INCOME') {
      balance += tx.amount;
    } else {
      balance -= tx.amount;
    }

    if (tx.date.startsWith(`${month}-`)) {
      if (tx.type === 'INCOME') {
        income += tx.amount;
      } else {
        expense += tx.amount;
        expenseByCategory.set(
          tx.categoryId,
          (expenseByCategory.get(tx.categoryId) ?? 0) + tx.amount
        );
      }
    }
  }

  return buildSummaryResult({
    month,
    balance,
    income,
    expense,
    expenseByCategory,
    monthBudgets,
    categories,
  });
}

export async function getUserSummary(userId: string, month: string): Promise<SummaryResult> {
  const uid = new Types.ObjectId(userId);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;

  const [walletAgg, txAgg, monthBudgets, categories] = await Promise.all([
    Wallet.aggregate<{ total: number }>([
      { $match: { userId: uid } },
      { $group: { _id: null, total: { $sum: '$initialBalance' } } },
    ]),
    Transaction.aggregate<{
      allTime: Array<{ _id: CategoryType; total: number }>;
      monthByCategory: Array<{ _id: { type: CategoryType; categoryId: Types.ObjectId }; total: number }>;
    }>([
      { $match: { userId: uid } },
      {
        $facet: {
          allTime: [{ $group: { _id: '$type', total: { $sum: '$amount' } } }],
          monthByCategory: [
            { $match: { date: { $gte: monthStart, $lte: monthEnd } } },
            {
              $group: {
                _id: { type: '$type', categoryId: '$categoryId' },
                total: { $sum: '$amount' },
              },
            },
          ],
        },
      },
    ]),
    Budget.find({ userId: uid, month }).select('categoryId month limit').lean(),
    Category.find({ userId: uid }).select('name type').lean(),
  ]);

  let balance = walletAgg[0]?.total ?? 0;
  const facet = txAgg[0];

  for (const row of facet?.allTime ?? []) {
    if (row._id === 'INCOME') balance += row.total;
    else balance -= row.total;
  }

  let income = 0;
  let expense = 0;
  const expenseByCategory = new Map<string, number>();

  for (const row of facet?.monthByCategory ?? []) {
    if (row._id.type === 'INCOME') {
      income += row.total;
    } else {
      expense += row.total;
      const cid = String(row._id.categoryId);
      expenseByCategory.set(cid, (expenseByCategory.get(cid) ?? 0) + row.total);
    }
  }

  return buildSummaryResult({
    month,
    balance,
    income,
    expense,
    expenseByCategory,
    monthBudgets: monthBudgets.map((b) => ({
      _id: String(b._id),
      categoryId: String(b.categoryId),
      month: b.month,
      limit: b.limit,
    })),
    categories: categories.map((c) => ({
      _id: String(c._id),
      name: c.name,
      type: c.type,
    })),
  });
}
