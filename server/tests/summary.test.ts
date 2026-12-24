import { describe, expect, it } from 'vitest';
import {
  calculateSummary,
  classifyBudgetStatus,
  computeBudgetPercent,
} from '../src/services/summary';
import {
  isFutureVietnamDate,
  isOlderThanFiveYearsVietnamDate,
  isValidDateString,
  isValidMonthString,
  isWithinBudgetMonthRange,
} from '../src/services/date';

const baseCategories = [
  { _id: 'cat-income', name: 'Lương', type: 'INCOME' as const },
  { _id: 'cat-food', name: 'Ăn uống', type: 'EXPENSE' as const },
  { _id: 'cat-travel', name: 'Đi lại', type: 'EXPENSE' as const },
];

describe('calculateSummary & classifyBudgetStatus', () => {
  it('calculates initial balance, monthly income, monthly expense, and 80% warning', () => {
    const res = calculateSummary({
      month: '2026-12',
      wallets: [{ initialBalance: 1_000_000 }],
      allTransactions: [
        { categoryId: 'cat-income', type: 'INCOME', amount: 500_000, date: '2026-12-01' },
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 80_000, date: '2026-12-05' },
      ],
      monthBudgets: [{ _id: 'b1', categoryId: 'cat-food', month: '2026-12', limit: 100_000 }],
      categories: baseCategories,
    });

    expect(res.balance).toBe(1_420_000);
    expect(res.income).toBe(500_000);
    expect(res.expense).toBe(80_000);
    expect(res.alerts).toHaveLength(1);
    expect(res.alerts[0].percent).toBe(80);
    expect(res.alerts[0].status).toBe('WARNING');
    expect(res.byCategory[0]).toMatchObject({
      categoryId: 'cat-food',
      categoryName: 'Ăn uống',
      total: 80_000,
      percentage: 100,
    });
  });

  it('tracks 110% exceeded after adding 30.000đ expense', () => {
    const res = calculateSummary({
      month: '2026-12',
      wallets: [{ initialBalance: 1_000_000 }],
      allTransactions: [
        { categoryId: 'cat-income', type: 'INCOME', amount: 500_000, date: '2026-12-01' },
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 80_000, date: '2026-12-05' },
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 30_000, date: '2026-12-06' },
      ],
      monthBudgets: [{ _id: 'b1', categoryId: 'cat-food', month: '2026-12', limit: 100_000 }],
      categories: baseCategories,
    });

    expect(res.balance).toBe(1_390_000);
    expect(res.expense).toBe(110_000);
    expect(res.alerts[0].percent).toBe(110);
    expect(res.alerts[0].status).toBe('EXCEEDED');
  });

  it('tracks exact 100% reached when expense equals budget limit', () => {
    const res = calculateSummary({
      month: '2026-12',
      wallets: [{ initialBalance: 1_000_000 }],
      allTransactions: [
        { categoryId: 'cat-income', type: 'INCOME', amount: 500_000, date: '2026-12-01' },
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 80_000, date: '2026-12-05' },
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 20_000, date: '2026-12-06' },
      ],
      monthBudgets: [{ _id: 'b1', categoryId: 'cat-food', month: '2026-12', limit: 100_000 }],
      categories: baseCategories,
    });

    expect(res.balance).toBe(1_400_000);
    expect(res.expense).toBe(100_000);
    expect(res.alerts[0].percent).toBe(100);
    expect(res.alerts[0].status).toBe('REACHED');
  });

  it('keeps initial wallet balance out of monthly income and handles empty month', () => {
    const res = calculateSummary({
      month: '2026-11',
      wallets: [{ initialBalance: 1_000_000 }, { initialBalance: 250_000 }],
      allTransactions: [
        { categoryId: 'cat-income', type: 'INCOME', amount: 500_000, date: '2026-12-01' },
      ],
      monthBudgets: [],
      categories: baseCategories,
    });

    expect(res.balance).toBe(1_750_000);
    expect(res.income).toBe(0);
    expect(res.expense).toBe(0);
    expect(res.byCategory).toEqual([]);
    expect(res.alerts).toEqual([]);
  });

  it('handles 79%, 80%, 100%, 100.1%, and 99.9% boundaries without rounding drift', () => {
    expect(classifyBudgetStatus(79_000, 100_000)).toBe('OK');
    expect(classifyBudgetStatus(80_000, 100_000)).toBe('WARNING');
    expect(classifyBudgetStatus(99_999, 100_000)).toBe('WARNING');
    expect(computeBudgetPercent(99_999, 100_000)).toBe(99);
    expect(classifyBudgetStatus(100_000, 100_000)).toBe('REACHED');
    expect(computeBudgetPercent(100_000, 100_000)).toBe(100);
    expect(classifyBudgetStatus(100_001, 100_000)).toBe('EXCEEDED');
    expect(computeBudgetPercent(100_001, 100_000)).toBe(101);
  });

  it('sums multiple categories and computes breakdown percentages', () => {
    const res = calculateSummary({
      month: '2026-12',
      wallets: [{ initialBalance: 0 }],
      allTransactions: [
        { categoryId: 'cat-food', type: 'EXPENSE', amount: 75_000, date: '2026-12-02' },
        { categoryId: 'cat-travel', type: 'EXPENSE', amount: 25_000, date: '2026-12-03' },
      ],
      monthBudgets: [],
      categories: baseCategories,
    });

    expect(res.income).toBe(0);
    expect(res.expense).toBe(100_000);
    expect(res.balance).toBe(-100_000);
    expect(res.byCategory[0]).toMatchObject({ categoryId: 'cat-food', percentage: 75 });
    expect(res.byCategory[1]).toMatchObject({ categoryId: 'cat-travel', percentage: 25 });
  });
});

describe('date service', () => {
  it('validates real calendar dates and rejects invalid ones', () => {
    expect(isValidDateString('2026-12-23')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidMonthString('2026-12')).toBe(true);
    expect(isValidMonthString('2026-00')).toBe(false);
  });

  it('flags far-future dates accurately', () => {
    expect(isFutureVietnamDate('2099-01-01')).toBe(true);
    expect(isFutureVietnamDate('2020-01-01')).toBe(false);
  });

  it('enforces 5-year transaction lookback and ±12-month budget range', () => {
    expect(isOlderThanFiveYearsVietnamDate('2000-01-01')).toBe(true);
    expect(isOlderThanFiveYearsVietnamDate('2025-01-01')).toBe(false);
    expect(isWithinBudgetMonthRange('2026-12', '2026-12')).toBe(true);
    expect(isWithinBudgetMonthRange('2027-12', '2026-12')).toBe(true);
    expect(isWithinBudgetMonthRange('2028-01', '2026-12')).toBe(false);
    expect(isWithinBudgetMonthRange('2025-11', '2026-12')).toBe(false);
  });
});
