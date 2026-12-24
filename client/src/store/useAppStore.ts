import { create } from 'zustand';
import { getVietnamCurrentMonth } from '@/lib/format';
import type { Budget, Category, Summary, Transaction, User, Wallet } from '@/types';

export type SseStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
export type FinanceEntity = 'wallet' | 'category' | 'transaction' | 'budget' | 'all';

export const CACHE_TTL_MS = 30_000;

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

export interface EntityVersions {
  wallet: number;
  category: number;
  transaction: number;
  budget: number;
  all: number;
}

const initialEntityVersions = (): EntityVersions => ({
  wallet: 0,
  category: 0,
  transaction: 0,
  budget: 0,
  all: 0,
});

export function isCacheFresh(fetchedAt?: number, ttlMs: number = CACHE_TTL_MS): boolean {
  if (!fetchedAt) return false;
  return Date.now() - fetchedAt < ttlMs;
}

interface AppState {
  user: User | null;
  month: string;
  defaultMonth: string;
  sseStatus: SseStatus;
  entityVersions: EntityVersions;
  summaryCache: Record<string, CacheEntry<Summary>>;
  transactionsCache: Record<string, CacheEntry<Transaction[]>>;
  walletsCache: CacheEntry<Wallet[]> | null;
  categoriesCache: CacheEntry<Category[]> | null;
  budgetsCache: CacheEntry<Budget[]> | null;
  lastRevalidatedAt: number | null;
  setUser: (user: User | null) => void;
  setMonth: (month: string) => void;
  setDefaultMonth: (month: string) => void;
  setSseStatus: (status: SseStatus) => void;
  setSummaryCache: (month: string, data: Summary) => void;
  setTransactionsCache: (month: string, data: Transaction[]) => void;
  setWalletsCache: (data: Wallet[]) => void;
  setCategoriesCache: (data: Category[]) => void;
  setBudgetsCache: (data: Budget[]) => void;
  markEntityChanged: (entity: FinanceEntity) => void;
  invalidateFinanceCaches: (entity?: FinanceEntity) => void;
  reset: () => void;
}

function expireRecord<T>(record: Record<string, CacheEntry<T>>): Record<string, CacheEntry<T>> {
  const next: Record<string, CacheEntry<T>> = {};
  for (const [k, v] of Object.entries(record)) {
    next[k] = { data: v.data, fetchedAt: 0 };
  }
  return next;
}

function expireCachesByEntity(state: AppState, entity: FinanceEntity) {
  const expireAll = entity === 'all';
  const expireSummary = expireAll || entity === 'wallet' || entity === 'category' || entity === 'transaction' || entity === 'budget';
  const expireTx = expireAll || entity === 'wallet' || entity === 'category' || entity === 'transaction';
  const expireWallets = expireAll || entity === 'wallet';
  const expireCategories = expireAll || entity === 'category';
  const expireBudgets = expireAll || entity === 'category' || entity === 'budget';

  return {
    summaryCache: expireSummary ? expireRecord(state.summaryCache) : state.summaryCache,
    transactionsCache: expireTx ? expireRecord(state.transactionsCache) : state.transactionsCache,
    walletsCache:
      expireWallets && state.walletsCache
        ? { data: state.walletsCache.data, fetchedAt: 0 }
        : state.walletsCache,
    categoriesCache:
      expireCategories && state.categoriesCache
        ? { data: state.categoriesCache.data, fetchedAt: 0 }
        : state.categoriesCache,
    budgetsCache:
      expireBudgets && state.budgetsCache
        ? { data: state.budgetsCache.data, fetchedAt: 0 }
        : state.budgetsCache,
  };
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  month: getVietnamCurrentMonth(),
  defaultMonth: getVietnamCurrentMonth(),
  sseStatus: 'disconnected',
  entityVersions: initialEntityVersions(),
  summaryCache: {},
  transactionsCache: {},
  walletsCache: null,
  categoriesCache: null,
  budgetsCache: null,
  lastRevalidatedAt: null,
  setUser: (user) =>
    set((state) => {
      // Clear financial caches whenever account changes or clears
      if (state.user?._id && state.user._id !== user?._id) {
        return {
          user,
          summaryCache: {},
          transactionsCache: {},
          walletsCache: null,
          categoriesCache: null,
          budgetsCache: null,
          entityVersions: initialEntityVersions(),
          lastRevalidatedAt: null,
        };
      }
      return { user };
    }),
  setMonth: (month) => set({ month }),
  setDefaultMonth: (defaultMonth) => set({ defaultMonth }),
  setSseStatus: (sseStatus) => set({ sseStatus }),
  setSummaryCache: (month, data) =>
    set((state) => {
      const now = Date.now();
      return {
        summaryCache: { ...state.summaryCache, [month]: { data, fetchedAt: now } },
        lastRevalidatedAt: now,
      };
    }),
  setTransactionsCache: (month, data) =>
    set((state) => {
      const now = Date.now();
      return {
        transactionsCache: { ...state.transactionsCache, [month]: { data, fetchedAt: now } },
        lastRevalidatedAt: now,
      };
    }),
  setWalletsCache: (data) =>
    set({ walletsCache: { data, fetchedAt: Date.now() }, lastRevalidatedAt: Date.now() }),
  setCategoriesCache: (data) =>
    set({ categoriesCache: { data, fetchedAt: Date.now() }, lastRevalidatedAt: Date.now() }),
  setBudgetsCache: (data) =>
    set({ budgetsCache: { data, fetchedAt: Date.now() }, lastRevalidatedAt: Date.now() }),
  markEntityChanged: (entity) =>
    set((state) => ({
      ...expireCachesByEntity(state, entity),
      entityVersions: {
        ...state.entityVersions,
        [entity]: state.entityVersions[entity] + 1,
      },
    })),
  invalidateFinanceCaches: (entity = 'all') =>
    set((state) => expireCachesByEntity(state, entity)),
  reset: () =>
    set({
      user: null,
      month: getVietnamCurrentMonth(),
      defaultMonth: getVietnamCurrentMonth(),
      sseStatus: 'disconnected',
      entityVersions: initialEntityVersions(),
      summaryCache: {},
      transactionsCache: {},
      walletsCache: null,
      categoriesCache: null,
      budgetsCache: null,
      lastRevalidatedAt: null,
    }),
}));
