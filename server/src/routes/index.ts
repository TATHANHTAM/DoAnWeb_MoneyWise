import { Router } from 'express';
import { login, logout, me, refresh, register } from '../controllers/authController';
import {
  createBudget,
  deleteBudget,
  getBudget,
  listBudgets,
  updateBudget,
} from '../controllers/budgetController';
import {
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  updateCategory,
} from '../controllers/categoryController';
import { issueEventToken, subscribeEvents } from '../controllers/eventController';
import { getHealth } from '../controllers/healthController';
import { exportExcelReport } from '../controllers/reportController';
import { getSummary } from '../controllers/summaryController';
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
} from '../controllers/transactionController';
import {
  createWallet,
  deleteWallet,
  getWallet,
  listWallets,
  updateWallet,
} from '../controllers/walletController';
import { listUsers, updateUserStatus } from '../controllers/adminController';
import { requireAdmin, requireAuth } from '../middleware/auth';

export const apiRouter = Router();

apiRouter.get('/health', getHealth);

// Auth
apiRouter.post('/auth/register', register);
apiRouter.post('/auth/login', login);
apiRouter.post('/auth/refresh', refresh);
apiRouter.post('/auth/logout', logout);
apiRouter.get('/auth/me', requireAuth, me);

// SSE (token issued via cookie auth, stream connected via Bearer header)
apiRouter.post('/events/token', requireAuth, issueEventToken);
apiRouter.get('/events', subscribeEvents);

// Wallets
apiRouter.get('/wallets', requireAuth, listWallets);
apiRouter.post('/wallets', requireAuth, createWallet);
apiRouter.get('/wallets/:id', requireAuth, getWallet);
apiRouter.patch('/wallets/:id', requireAuth, updateWallet);
apiRouter.delete('/wallets/:id', requireAuth, deleteWallet);

// Categories
apiRouter.get('/categories', requireAuth, listCategories);
apiRouter.post('/categories', requireAuth, createCategory);
apiRouter.get('/categories/:id', requireAuth, getCategory);
apiRouter.patch('/categories/:id', requireAuth, updateCategory);
apiRouter.delete('/categories/:id', requireAuth, deleteCategory);

// Transactions
apiRouter.get('/transactions', requireAuth, listTransactions);
apiRouter.post('/transactions', requireAuth, createTransaction);
apiRouter.get('/transactions/:id', requireAuth, getTransaction);
apiRouter.patch('/transactions/:id', requireAuth, updateTransaction);
apiRouter.delete('/transactions/:id', requireAuth, deleteTransaction);

// Budgets
apiRouter.get('/budgets', requireAuth, listBudgets);
apiRouter.post('/budgets', requireAuth, createBudget);
apiRouter.get('/budgets/:id', requireAuth, getBudget);
apiRouter.patch('/budgets/:id', requireAuth, updateBudget);
apiRouter.delete('/budgets/:id', requireAuth, deleteBudget);

// Summary & Excel report
apiRouter.get('/summary', requireAuth, getSummary);
apiRouter.get('/reports/excel', requireAuth, exportExcelReport);

// Admin
apiRouter.get('/admin/users', requireAuth, requireAdmin, listUsers);
apiRouter.patch('/admin/users/:id', requireAuth, requireAdmin, updateUserStatus);
