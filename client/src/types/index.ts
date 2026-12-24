export type UserRole = 'USER' | 'ADMIN';
export type CategoryType = 'INCOME' | 'EXPENSE';
export type BudgetStatus = 'OK' | 'WARNING' | 'REACHED' | 'EXCEEDED';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface Wallet {
  _id: string;
  name: string;
  initialBalance: number;
  createdAt?: string;
}

export interface Category {
  _id: string;
  name: string;
  type: CategoryType;
  createdAt?: string;
}

export interface Transaction {
  _id: string;
  walletId: { _id: string; name: string } | string;
  categoryId: { _id: string; name: string; type: CategoryType } | string;
  type: CategoryType;
  amount: number;
  date: string;
  note: string;
  createdAt?: string;
}

export interface Budget {
  _id: string;
  categoryId: { _id: string; name: string; type: CategoryType } | string;
  month: string;
  limit: number;
  createdAt?: string;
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

export interface Summary {
  month: string;
  balance: number;
  income: number;
  expense: number;
  byCategory: CategoryBreakdownItem[];
  budgetProgress: BudgetAlertItem[];
  alerts: BudgetAlertItem[];
}
