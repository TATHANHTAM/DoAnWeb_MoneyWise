'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { apiFetch, ApiClientError } from '@/lib/api-client';
import {
  formatDateVn,
  formatMonthLabel,
  formatVnd,
  getRefName,
  isValidMonthString,
  resolveMonthParam,
} from '@/lib/format';
import { isCacheFresh, useAppStore } from '@/store/useAppStore';
import type { BudgetAlertItem, Category, Summary, Transaction, Wallet as WalletType } from '@/types';

const CHART_COLORS = [
  '#2563eb',
  '#0d9488',
  '#ea580c',
  '#eab308',
  '#0284c7',
  '#16a34a',
  '#dc2626',
  '#d97706',
];

function alertTone(status: BudgetAlertItem['status']) {
  if (status === 'EXCEEDED') return 'danger';
  if (status === 'REACHED') return 'orange';
  if (status === 'WARNING') return 'warning';
  return 'income';
}

function barColor(status: BudgetAlertItem['status']) {
  if (status === 'EXCEEDED') return 'bg-red-600';
  if (status === 'REACHED') return 'bg-orange-500';
  if (status === 'WARNING') return 'bg-amber-500';
  return 'bg-emerald-500';
}

export function DashboardClient({
  initialMonth,
  defaultMonth,
  initialSummary,
  initialTransactions,
}: {
  initialMonth: string;
  defaultMonth: string;
  initialSummary: Summary;
  initialTransactions: Transaction[];
}) {
  const [month, setLocalMonth] = useState(initialMonth);
  const [summary, setSummary] = useState<Summary | null>(initialSummary);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>(
    initialTransactions.slice(0, 6)
  );
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revalidating, setRevalidating] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; targetMonth?: string } | null>(null);

  // Quick-add transaction modal & lazy-loaded metadata
  const [formOpen, setFormOpen] = useState(false);
  const [quickAddLoading, setQuickAddLoading] = useState(false);
  const [wallets, setWallets] = useState<WalletType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const setStoreMonth = useAppStore((s) => s.setMonth);
  const setSummaryCache = useAppStore((s) => s.setSummaryCache);
  const setTransactionsCache = useAppStore((s) => s.setTransactionsCache);
  const setWalletsCache = useAppStore((s) => s.setWalletsCache);
  const setCategoriesCache = useAppStore((s) => s.setCategoriesCache);
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);

  const walletVer = useAppStore((s) => s.entityVersions.wallet);
  const categoryVer = useAppStore((s) => s.entityVersions.category);
  const txVer = useAppStore((s) => s.entityVersions.transaction);
  const budgetVer = useAppStore((s) => s.entityVersions.budget);
  const allVer = useAppStore((s) => s.entityVersions.all);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const activeMonthRef = useRef(month);
  activeMonthRef.current = month;
  const lastReloadSignalRef = useRef(
    `${walletVer}:${categoryVer}:${txVer}:${budgetVer}:${allVer}`
  );
  const lastMetaSignalRef = useRef(`${walletVer}:${categoryVer}:${allVer}`);

  // Hydrate Zustand cache once from SSR props
  useEffect(() => {
    setStoreMonth(initialMonth);
    setSummaryCache(initialMonth, initialSummary);
    setTransactionsCache(initialMonth, initialTransactions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMonth]);

  // Cleanup any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const ensureMetadata = useCallback(
    async (force = false): Promise<{ wallets: WalletType[]; categories: Category[] } | null> => {
      const state = useAppStore.getState();
      if (
        !force &&
        state.walletsCache &&
        state.categoriesCache &&
        isCacheFresh(state.walletsCache.fetchedAt) &&
        isCacheFresh(state.categoriesCache.fetchedAt)
      ) {
        setWallets(state.walletsCache.data);
        setCategories(state.categoriesCache.data);
        setMetaLoaded(true);
        return { wallets: state.walletsCache.data, categories: state.categoriesCache.data };
      }

      try {
        const [w, c] = await Promise.all([
          apiFetch<WalletType[]>('/wallets'),
          apiFetch<Category[]>('/categories'),
        ]);
        setWallets(w);
        setCategories(c);
        setWalletsCache(w);
        setCategoriesCache(c);
        setMetaLoaded(true);
        return { wallets: w, categories: c };
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Không thể tải ví và danh mục');
        return null;
      }
    },
    [setWalletsCache, setCategoriesCache]
  );

  // Lazily check wallets/categories when dashboard has no transactions so onboarding CTAs are accurate
  useEffect(() => {
    if (recentTransactions.length === 0 && !metaLoaded) {
      void ensureMetadata(false);
    }
  }, [recentTransactions.length, metaLoaded, ensureMetadata]);

  const loadData = useCallback(
    async (targetMonth: string, forceFresh = false) => {
      const seq = ++reqSeqRef.current;
      abortRef.current?.abort();

      const state = useAppStore.getState();
      const cachedSummary = state.summaryCache[targetMonth];
      const cachedTx = state.transactionsCache[targetMonth];

      if (cachedSummary) {
        setSummary(cachedSummary.data);
        setLoadingMonth(false);
      } else {
        // Avoid showing stale numbers from a different month under the new month heading
        setSummary(null);
        setRecentTransactions([]);
        setLoadingMonth(true);
      }

      if (cachedTx) {
        setRecentTransactions(cachedTx.data.slice(0, 6));
      }

      if (
        !forceFresh &&
        cachedSummary &&
        cachedTx &&
        isCacheFresh(cachedSummary.fetchedAt) &&
        isCacheFresh(cachedTx.fetchedAt)
      ) {
        setRevalidating(false);
        setLoadingMonth(false);
        setError(null);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setRevalidating(Boolean(cachedSummary));
      setError(null);

      try {
        const [nextSummary, nextTx] = await Promise.all([
          apiFetch<Summary>(`/summary?month=${encodeURIComponent(targetMonth)}`, {
            signal: controller.signal,
          }),
          apiFetch<Transaction[]>(`/transactions?month=${encodeURIComponent(targetMonth)}`, {
            signal: controller.signal,
          }),
        ]);

        // Always update cache for completed responses unless a newer request for the SAME month superseded it
        if (seq !== reqSeqRef.current || activeMonthRef.current !== targetMonth) {
          return;
        }

        setSummaryCache(targetMonth, nextSummary);
        setTransactionsCache(targetMonth, nextTx);
        setSummary(nextSummary);
        setRecentTransactions(nextTx.slice(0, 6));
      } catch (err) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setError(err instanceof ApiClientError ? err.message : 'Không thể tải lại số liệu');
      } finally {
        if (seq === reqSeqRef.current) {
          setRevalidating(false);
          setLoadingMonth(false);
        }
      }
    },
    [setSummaryCache, setTransactionsCache]
  );

  // Scoped SSE / mutation revalidation
  useEffect(() => {
    const signal = `${walletVer}:${categoryVer}:${txVer}:${budgetVer}:${allVer}`;
    if (signal === lastReloadSignalRef.current) return;
    lastReloadSignalRef.current = signal;
    void loadData(month, true);
  }, [walletVer, categoryVer, txVer, budgetVer, allVer, month, loadData]);

  // Refresh wallets/categories cache when wallet/category/all SSE events arrive
  useEffect(() => {
    const metaSignal = `${walletVer}:${categoryVer}:${allVer}`;
    if (metaSignal === lastMetaSignalRef.current) return;
    lastMetaSignalRef.current = metaSignal;
    if (metaLoaded || formOpen) {
      void ensureMetadata(true);
    }
  }, [walletVer, categoryVer, allVer, metaLoaded, formOpen, ensureMetadata]);

  // Keep month synced with browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextMonth = resolveMonthParam(sp.get('month'), defaultMonth);
      setLocalMonth(nextMonth);
      setStoreMonth(nextMonth);
      void loadData(nextMonth, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [defaultMonth, setStoreMonth, loadData]);

  const handleMonthChange = (nextMonth: string) => {
    if (!isValidMonthString(nextMonth)) return;
    setFeedback(null);
    setLocalMonth(nextMonth);
    setStoreMonth(nextMonth);
    const nextUrl =
      nextMonth === defaultMonth
        ? '/dashboard'
        : `/dashboard?month=${encodeURIComponent(nextMonth)}`;
    window.history.pushState(null, '', nextUrl);
    void loadData(nextMonth, false);
  };

  const handleOpenQuickAdd = async () => {
    setError(null);
    setQuickAddLoading(true);
    try {
      const meta = await ensureMetadata(false);
      if (meta) {
        setFormOpen(true);
      }
    } finally {
      setQuickAddLoading(false);
    }
  };

  const handleQuickAddSaved = (saved?: Transaction) => {
    markEntityChanged('transaction');
    if (saved) {
      const savedMonth = saved.date.slice(0, 7);
      if (savedMonth !== month) {
        setFeedback({
          message: `Đã lưu giao dịch vào ${formatMonthLabel(savedMonth)}.`,
          targetMonth: savedMonth,
        });
      } else {
        setFeedback({ message: 'Đã thêm giao dịch mới.' });
      }
    } else {
      setFeedback({ message: 'Đã thêm giao dịch mới.' });
    }
  };

  const exceededAlerts = summary?.budgetProgress.filter((b) => b.status === 'EXCEEDED') ?? [];
  const dashboardReturnPath =
    month === defaultMonth ? '/dashboard' : `/dashboard?month=${encodeURIComponent(month)}`;
  const budgetSettingsHref = `/settings?tab=budgets&month=${encodeURIComponent(month)}`;
  const transactionsHref = `/transactions?month=${encodeURIComponent(month)}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="animate-fade-up flex flex-col gap-4 rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Tổng quan tài chính</h1>
            {revalidating && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-primary"
              >
                <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                Đang đồng bộ...
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">{formatMonthLabel(month)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="dash-month" className="text-xs font-semibold text-ink">
              Tháng:
            </label>
            <input
              id="dash-month"
              type="month"
              value={month}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="min-h-[40px] rounded-xl border border-surface-border bg-surface-card px-3 py-1.5 text-sm font-medium text-ink shadow-sm focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
          </div>
          <Button
            size="sm"
            loading={quickAddLoading}
            onClick={() => void handleOpenQuickAdd()}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thêm giao dịch
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <span>{feedback.message}</span>
          {feedback.targetMonth && (
            <button
              type="button"
              onClick={() => handleMonthChange(feedback.targetMonth!)}
              className="font-bold underline hover:text-emerald-700 dark:hover:text-emerald-100 cursor-pointer"
            >
              Xem {formatMonthLabel(feedback.targetMonth)}
            </button>
          )}
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadData(month, true)} />}

      {loadingMonth || !summary ? (
        <LoadingState label={`Đang tải số liệu ${formatMonthLabel(month)}...`} />
      ) : (
        <>
          {/* Single Grouped Exceeded Banner (>100% only) */}
          {exceededAlerts.length > 0 && (
            <div
              role="alert"
              className="animate-fade-up rounded-2xl border border-red-300 bg-red-50 p-4 text-red-950 shadow-sm dark:border-red-800/80 dark:bg-red-950/55 dark:text-red-100"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-200 text-red-800 dark:bg-red-900/70 dark:text-red-200">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold">
                      {exceededAlerts.length === 1
                        ? `Danh mục ${exceededAlerts[0].categoryName} đã vượt hạn mức (${exceededAlerts[0].percent}%)`
                        : `Có ${exceededAlerts.length} danh mục đã vượt hạn mức trong ${formatMonthLabel(month)}`}
                    </p>
                    <p className="text-xs text-red-900/90 dark:text-red-200/90">
                      {exceededAlerts
                        .map(
                          (a) =>
                            `${a.categoryName}: ${formatVnd(a.spent)} / ${formatVnd(a.limit)} (${a.percent}%)`
                        )
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                <Link
                  href={budgetSettingsHref}
                  className={buttonClasses({
                    variant: 'danger',
                    size: 'sm',
                    className: 'shrink-0 self-start sm:self-center',
                  })}
                >
                  Xem ngân sách
                </Link>
              </div>
            </div>
          )}

          {/* KPI Cards: mobile puts balance on top and income/expense side-by-side */}
          <div
            className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-4 lg:grid-cols-3 ${
              revalidating ? 'opacity-85' : 'opacity-100'
            }`}
          >
            <div className="col-span-2 animate-fade-up stagger-1 relative min-w-0 rounded-2xl bg-[#0f3d7a] p-4 text-white shadow-glow sm:p-5 lg:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-sky-100">Số dư hiện tại</span>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white sm:h-9 sm:w-9">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p
                data-testid="kpi-balance"
                className="mt-2.5 break-words font-mono text-2xl font-bold leading-snug tabular-nums text-white sm:mt-3 xl:text-[1.7rem]"
              >
                {formatVnd(summary.balance)}
              </p>
              <p className="mt-1 text-xs text-sky-100/95">
                Số dư tích lũy toàn thời gian (gồm đầu kỳ)
              </p>
            </div>

            <div className="animate-fade-up stagger-2 relative min-w-0 rounded-2xl bg-emerald-700 p-4 text-white shadow-card sm:p-5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-emerald-100 sm:text-sm">Thu tháng</span>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-emerald-100 sm:h-9 sm:w-9 sm:rounded-xl">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p
                data-testid="kpi-income"
                className="mt-2 break-words font-mono text-base font-bold leading-snug tabular-nums text-white sm:mt-3 sm:text-xl xl:text-[1.6rem]"
              >
                {formatVnd(summary.income)}
              </p>
              <p className="mt-1 text-[11px] text-emerald-100/95 sm:text-xs">
                Chỉ trong {formatMonthLabel(month)}
              </p>
            </div>

            <div className="animate-fade-up stagger-3 relative min-w-0 rounded-2xl bg-orange-700 p-4 text-white shadow-card sm:p-5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-orange-100 sm:text-sm">Chi tháng</span>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-orange-100 sm:h-9 sm:w-9 sm:rounded-xl">
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p
                data-testid="kpi-expense"
                className="mt-2 break-words font-mono text-base font-bold leading-snug tabular-nums text-white sm:mt-3 sm:text-xl xl:text-[1.6rem]"
              >
                {formatVnd(summary.expense)}
              </p>
              <p className="mt-1 text-[11px] text-orange-100/95 sm:text-xs">
                Chỉ trong {formatMonthLabel(month)}
              </p>
            </div>
          </div>

          {/* Main Grid: mobile shows Budget & Recent before Chart; desktop shows Chart + Budget then Recent */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Budget Progress */}
            <Card className="order-1 animate-fade-up stagger-4 lg:order-2 lg:col-span-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Tiến độ ngân sách</h2>
                <Link
                  href={budgetSettingsHref}
                  className="text-xs font-semibold text-brand-primary hover:underline"
                >
                  Chỉnh hạn mức
                </Link>
              </div>
              {summary.budgetProgress.length === 0 ? (
                <EmptyState
                  title="Chưa đặt hạn mức"
                  description="Đặt hạn mức theo tháng cho từng danh mục chi để theo dõi tiến độ."
                  action={
                    <Link
                      href={budgetSettingsHref}
                      className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                    >
                      Thiết lập ngân sách
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {summary.budgetProgress.map((b) => (
                    <div key={b.budgetId} className="space-y-1.5" data-testid={`budget-item-${b.categoryName}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="break-words font-semibold text-ink">{b.categoryName}</span>
                        {b.status === 'OK' ? (
                          <span className="font-mono text-xs font-semibold tabular-nums text-ink-muted">
                            {b.percent}%
                          </span>
                        ) : (
                          <Badge tone={alertTone(b.status)} className="gap-1">
                            {b.status === 'EXCEEDED' ? (
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            ) : b.status === 'REACHED' ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            )}
                            {b.status === 'EXCEEDED'
                              ? `Vượt hạn mức (${b.percent}%)`
                              : b.status === 'REACHED'
                                ? 'Đạt 100% hạn mức'
                                : `Sắp vượt (${b.percent}%)`}
                          </Badge>
                        )}
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barColor(b.status)}`}
                          style={{ width: `${Math.min(100, Math.max(0, b.percent))}%` }}
                        />
                      </div>
                      <p className="break-words font-mono text-xs tabular-nums text-ink-muted">
                        Đã chi {formatVnd(b.spent)} / {formatVnd(b.limit)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Recent Transactions */}
            <Card className="order-2 animate-fade-up stagger-5 lg:order-3 lg:col-span-12">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Giao dịch gần đây</h2>
                <Link
                  href={transactionsHref}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
                >
                  Xem tất cả
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {recentTransactions.length === 0 ? (
                <EmptyState
                  title="Chưa có giao dịch trong tháng"
                  description={
                    metaLoaded && wallets.length === 0
                      ? 'Hãy tạo ví tiền đầu tiên để bắt đầu ghi nhận thu chi.'
                      : metaLoaded && categories.length === 0
                        ? 'Bạn đã có ví. Hãy thêm danh mục thu hoặc chi để phân loại giao dịch.'
                        : 'Ghi khoản thu hoặc chi đầu tiên để theo dõi số dư và ngân sách.'
                  }
                  action={
                    metaLoaded && wallets.length === 0 ? (
                      <Link
                        href={`/settings?tab=wallets&returnTo=${encodeURIComponent(dashboardReturnPath)}`}
                        className={buttonClasses({ size: 'sm' })}
                      >
                        Tạo ví đầu tiên
                      </Link>
                    ) : metaLoaded && categories.length === 0 ? (
                      <Link
                        href={`/settings?tab=categories&returnTo=${encodeURIComponent(dashboardReturnPath)}`}
                        className={buttonClasses({ size: 'sm' })}
                      >
                        Tạo danh mục
                      </Link>
                    ) : (
                      <Button size="sm" onClick={() => void handleOpenQuickAdd()}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Thêm giao dịch đầu tiên
                      </Button>
                    )
                  }
                />
              ) : (
                <ul className="divide-y divide-surface-border">
                  {recentTransactions.map((tx) => (
                    <li key={tx._id}>
                      <Link
                        href={`/transactions/${tx._id}?from=${encodeURIComponent(dashboardReturnPath)}`}
                        className="-mx-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-3 transition-colors hover:bg-surface-muted/80 sm:flex-nowrap sm:gap-3"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              tx.type === 'INCOME'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300'
                            }`}
                          >
                            {tx.type === 'INCOME' ? (
                              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-ink">
                              {getRefName(tx.categoryId)}
                            </p>
                            <p className="break-words text-xs text-ink-muted">
                              {formatDateVn(tx.date)} · {getRefName(tx.walletId)}
                              {tx.note ? ` · ${tx.note}` : ''}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 break-words font-mono text-sm font-bold tabular-nums ${
                            tx.type === 'INCOME' ? 'text-brand-accent' : 'text-brand-warm'
                          }`}
                        >
                          {tx.type === 'INCOME' ? '+' : '-'}
                          {formatVnd(tx.amount)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Pie Chart */}
            <Card className="order-3 animate-fade-up stagger-6 lg:order-1 lg:col-span-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Chi tiêu theo danh mục</h2>
                <span className="text-xs text-ink-muted">{formatMonthLabel(month)}</span>
              </div>
              {summary.byCategory.length === 0 ? (
                <EmptyState
                  title="Chưa có khoản chi"
                  description="Thêm giao dịch chi tiêu để xem biểu đồ phân bổ theo danh mục."
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={summary.byCategory}
                        dataKey="total"
                        nameKey="categoryName"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {summary.byCategory.map((entry, idx) => (
                          <Cell
                            key={entry.categoryId}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val) => formatVnd(Number(val ?? 0))}
                        contentStyle={{
                          backgroundColor: 'var(--color-surface)',
                          borderColor: 'var(--color-border)',
                          color: 'var(--color-text)',
                          borderRadius: '12px',
                        }}
                        itemStyle={{ color: 'var(--color-text)' }}
                        labelStyle={{ color: 'var(--color-text-muted)' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', color: 'var(--color-text-muted)' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <TransactionFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleQuickAddSaved}
        wallets={wallets}
        categories={categories}
        editing={null}
        activeMonth={month}
        returnTo={dashboardReturnPath}
      />
    </div>
  );
}
