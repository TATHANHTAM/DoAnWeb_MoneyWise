'use client';

import { Download, Eye, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { Table } from '@/components/ui/Table';
import { ApiClientError, apiFetch, downloadExcelReport } from '@/lib/api-client';
import {
  formatDateVn,
  formatMonthLabel,
  formatVnd,
  getRefName,
  isValidMonthString,
  resolveMonthParam,
  resolveTypeFilter,
  type TypeFilter,
} from '@/lib/format';
import { isCacheFresh, useAppStore } from '@/store/useAppStore';
import type { Category, Transaction, Wallet } from '@/types';

function applyTypeFilter(list: Transaction[], filter: TypeFilter): Transaction[] {
  if (filter === 'ALL') return list;
  return list.filter((tx) => tx.type === filter);
}

function buildListUrl(month: string, defaultMonth: string, typeFilter: TypeFilter): string {
  const qs = new URLSearchParams();
  if (month !== defaultMonth) qs.set('month', month);
  if (typeFilter !== 'ALL') qs.set('type', typeFilter);
  const query = qs.toString();
  return query ? `/transactions?${query}` : '/transactions';
}

export function TransactionsClient({
  initialMonth,
  defaultMonth,
  initialType = 'ALL',
  initialTransactions,
  initialWallets,
  initialCategories,
}: {
  initialMonth: string;
  defaultMonth: string;
  initialType?: TypeFilter;
  initialTransactions?: Transaction[];
  initialWallets?: Wallet[];
  initialCategories?: Category[];
}) {
  const setStoreMonth = useAppStore((s) => s.setMonth);
  const setTransactionsCache = useAppStore((s) => s.setTransactionsCache);
  const setWalletsCache = useAppStore((s) => s.setWalletsCache);
  const setCategoriesCache = useAppStore((s) => s.setCategoriesCache);
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);

  const txVer = useAppStore((s) => s.entityVersions.transaction);
  const walletVer = useAppStore((s) => s.entityVersions.wallet);
  const categoryVer = useAppStore((s) => s.entityVersions.category);
  const allVer = useAppStore((s) => s.entityVersions.all);

  const [month, setMonth] = useState(initialMonth);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialType);
  const [transactions, setTransactions] = useState<Transaction[]>(
    applyTypeFilter(initialTransactions ?? [], initialType)
  );
  const [wallets, setWallets] = useState<Wallet[]>(initialWallets ?? []);
  const [categories, setCategories] = useState<Category[]>(initialCategories ?? []);
  const [loading, setLoading] = useState(!initialTransactions);
  const [revalidating, setRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; targetMonth?: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const activeMonthRef = useRef(month);
  const activeTypeRef = useRef(typeFilter);
  activeMonthRef.current = month;
  activeTypeRef.current = typeFilter;
  const lastReloadSignalRef = useRef(`${txVer}:${walletVer}:${categoryVer}:${allVer}`);

  // Hydrate full-month cache once from SSR props
  useEffect(() => {
    setStoreMonth(initialMonth);
    if (initialTransactions) setTransactionsCache(initialMonth, initialTransactions);
    if (initialWallets) setWalletsCache(initialWallets);
    if (initialCategories) setCategoriesCache(initialCategories);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMonth]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadAll = useCallback(
    async (targetMonth: string, targetType: TypeFilter, forceFresh = false) => {
      const seq = ++reqSeqRef.current;
      abortRef.current?.abort();

      const state = useAppStore.getState();
      const cachedFullMonth = state.transactionsCache[targetMonth];

      if (state.walletsCache) setWallets(state.walletsCache.data);
      if (state.categoriesCache) setCategories(state.categoriesCache.data);

      // Always filter locally from the full-month cache when available
      if (cachedFullMonth) {
        setTransactions(applyTypeFilter(cachedFullMonth.data, targetType));
        setLoading(false);
      } else {
        setTransactions([]);
        setLoading(true);
      }

      if (
        !forceFresh &&
        cachedFullMonth &&
        isCacheFresh(cachedFullMonth.fetchedAt) &&
        isCacheFresh(state.walletsCache?.fetchedAt) &&
        isCacheFresh(state.categoriesCache?.fetchedAt)
      ) {
        setRevalidating(false);
        setLoading(false);
        setError(null);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setRevalidating(Boolean(cachedFullMonth));
      setError(null);

      try {
        // Always fetch the full month so cache never gets polluted by filtered results
        const [txList, walletList, catList] = await Promise.all([
          apiFetch<Transaction[]>(`/transactions?month=${encodeURIComponent(targetMonth)}`, {
            signal: controller.signal,
          }),
          apiFetch<Wallet[]>('/wallets', { signal: controller.signal }),
          apiFetch<Category[]>('/categories', { signal: controller.signal }),
        ]);

        if (seq !== reqSeqRef.current || activeMonthRef.current !== targetMonth) {
          return;
        }

        setTransactionsCache(targetMonth, txList);
        setWalletsCache(walletList);
        setCategoriesCache(catList);
        setWallets(walletList);
        setCategories(catList);
        setTransactions(applyTypeFilter(txList, activeTypeRef.current));
      } catch (err) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setError(err instanceof ApiClientError ? err.message : 'Không thể tải danh sách giao dịch');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRevalidating(false);
        }
      }
    },
    [setTransactionsCache, setWalletsCache, setCategoriesCache]
  );

  // Scoped SSE / mutation revalidation
  useEffect(() => {
    const signal = `${txVer}:${walletVer}:${categoryVer}:${allVer}`;
    if (signal === lastReloadSignalRef.current) return;
    lastReloadSignalRef.current = signal;
    void loadAll(month, typeFilter, true);
  }, [txVer, walletVer, categoryVer, allVer, month, typeFilter, loadAll]);

  // Keep month & filter synced with browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextMonth = resolveMonthParam(sp.get('month'), defaultMonth);
      const nextType = resolveTypeFilter(sp.get('type'));
      setMonth(nextMonth);
      setTypeFilter(nextType);
      setStoreMonth(nextMonth);
      void loadAll(nextMonth, nextType, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [defaultMonth, setStoreMonth, loadAll]);

  const handleMonthChange = (nextMonth: string) => {
    if (!isValidMonthString(nextMonth)) return;
    setFeedback(null);
    setMonth(nextMonth);
    setStoreMonth(nextMonth);
    window.history.pushState(null, '', buildListUrl(nextMonth, defaultMonth, typeFilter));
    void loadAll(nextMonth, typeFilter, false);
  };

  const handleTypeChange = (nextType: TypeFilter) => {
    setFeedback(null);
    setTypeFilter(nextType);
    window.history.pushState(null, '', buildListUrl(month, defaultMonth, nextType));
    void loadAll(month, nextType, false);
  };

  const handleExport = async () => {
    setExporting(true);
    setFeedback(null);
    setError(null);
    try {
      await downloadExcelReport(month);
      setFeedback({ message: `Đã xuất file moneywise-${month}.xlsx` });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể xuất file Excel');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleting) return;
    const target = deleting;

    setDeleteLoading(true);
    setError(null);
    setFeedback(null);
    setDeleting(null);

    // Optimistic removal
    setTransactions((prev) => prev.filter((t) => t._id !== target._id));

    try {
      await apiFetch(`/transactions/${target._id}`, { method: 'DELETE' });
      markEntityChanged('transaction');
      setFeedback({ message: 'Đã xóa giao dịch.' });
    } catch (err) {
      // Safe rollback: only re-insert target if it still matches current filter and is absent
      setTransactions((prev) => {
        if (prev.some((t) => t._id === target._id)) return prev;
        if (target.date.slice(0, 7) !== activeMonthRef.current) return prev;
        if (activeTypeRef.current !== 'ALL' && target.type !== activeTypeRef.current) return prev;
        return [target, ...prev].sort((a, b) => b.date.localeCompare(a.date));
      });
      setError(err instanceof ApiClientError ? err.message : 'Không thể xóa giao dịch');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleFormSaved = (saved?: Transaction) => {
    markEntityChanged('transaction');
    if (saved) {
      const savedMonth = saved.date.slice(0, 7);
      if (savedMonth !== month) {
        setFeedback({
          message: `Đã lưu giao dịch vào ${formatMonthLabel(savedMonth)}.`,
          targetMonth: savedMonth,
        });
      } else if (typeFilter !== 'ALL' && saved.type !== typeFilter) {
        setFeedback({
          message: `Đã lưu giao dịch ${saved.type === 'INCOME' ? 'Thu nhập' : 'Chi tiêu'} (đang ẩn theo bộ lọc hiện tại).`,
        });
      } else {
        setFeedback({ message: editing ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch mới.' });
      }
    } else {
      setFeedback({ message: editing ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch mới.' });
    }
  };

  const currentListHref = buildListUrl(month, defaultMonth, typeFilter);
  const detailLink = (id: string) =>
    `/transactions/${id}?from=${encodeURIComponent(currentListHref)}`;

  return (
    <div className="space-y-5">
      <div className="animate-fade-up flex flex-col gap-3 rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Sổ giao dịch</h1>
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
          <p className="mt-0.5 text-sm text-ink-muted">
            Theo dõi thu chi và xuất báo cáo theo tháng.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exporting}
            onClick={() => void handleExport()}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất Excel ({formatMonthLabel(month)})
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thêm giao dịch
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-surface-border bg-surface-card p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="tx-filter-month" className="text-xs font-semibold text-ink">
              Tháng:
            </label>
            <input
              id="tx-filter-month"
              type="month"
              value={month}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="min-h-[40px] rounded-xl border border-surface-border bg-surface-card px-3 py-1.5 text-sm text-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="tx-filter-type" className="text-xs font-semibold text-ink">
              Loại:
            </label>
            <select
              id="tx-filter-type"
              value={typeFilter}
              onChange={(e) => handleTypeChange(e.target.value as TypeFilter)}
              className="min-h-[40px] rounded-xl border border-surface-border bg-surface-card px-3 py-1.5 text-sm text-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
            >
              <option value="ALL">Tất cả</option>
              <option value="EXPENSE">Chi tiêu</option>
              <option value="INCOME">Thu nhập</option>
            </select>
          </div>
        </div>
        {typeFilter !== 'ALL' && (
          <p className="text-xs text-ink-muted">
            Lưu ý: Xuất Excel luôn bao gồm toàn bộ thu và chi của {formatMonthLabel(month)}.
          </p>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200"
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

      {error && <ErrorState message={error} onRetry={() => void loadAll(month, typeFilter, true)} />}

      {loading ? (
        <LoadingState label="Đang tải giao dịch..." />
      ) : transactions.length === 0 ? (
        <EmptyState
          title="Chưa có giao dịch nào"
          description="Thử đổi tháng/loại lọc hoặc nhấn Thêm giao dịch để bắt đầu ghi chép."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Thêm giao dịch đầu tiên
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile & Tablet Cards (< 1024px) — zero horizontal scrolling to edit/delete */}
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {transactions.map((tx) => (
              <div
                key={tx._id}
                className={`flex flex-col justify-between space-y-2.5 rounded-2xl border border-surface-border border-l-4 bg-surface-card p-4 shadow-card ${
                  tx.type === 'INCOME' ? 'border-l-emerald-500' : 'border-l-orange-500'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-ink">
                        {getRefName(tx.categoryId)}
                      </p>
                      <p className="break-words text-xs text-ink-muted">
                        {formatDateVn(tx.date)} · {getRefName(tx.walletId)}
                      </p>
                    </div>
                    <Badge tone={tx.type === 'INCOME' ? 'income' : 'expense'}>
                      {tx.type === 'INCOME' ? 'Thu' : 'Chi'}
                    </Badge>
                  </div>
                  <p
                    className={`break-words font-mono text-lg font-bold tabular-nums ${
                      tx.type === 'INCOME' ? 'text-brand-accent' : 'text-brand-warm'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatVnd(tx.amount)}
                  </p>
                  {tx.note && <p className="break-words text-xs text-ink-muted">{tx.note}</p>}
                </div>
                <div className="flex items-center gap-2 border-t border-surface-border pt-2.5">
                  <Link
                    href={detailLink(tx._id)}
                    className={buttonClasses({ variant: 'secondary', size: 'sm', className: 'flex-1' })}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    Chi tiết
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Sửa giao dịch"
                    onClick={() => {
                      setEditing(tx);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Xóa giao dịch"
                    onClick={() => setDeleting(tx)}
                  >
                    <Trash2 className="h-4 w-4 text-status-danger" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (1024px+); compact columns on lg, full note column on xl */}
          <div className="hidden lg:block">
            <Table
              caption="Danh sách giao dịch thu chi"
              headers={[
                { label: 'Ngày' },
                { label: 'Ví' },
                { label: 'Danh mục' },
                { label: 'Loại', align: 'center' },
                { label: 'Số tiền', align: 'right' },
                { label: 'Ghi chú' },
                { label: 'Thao tác', align: 'right' },
              ]}
            >
              {transactions.map((tx) => (
                <tr key={tx._id} className="transition-colors hover:bg-surface-muted/60">
                  <td className="whitespace-nowrap px-3 py-3 text-ink-muted xl:px-4">
                    {formatDateVn(tx.date)}
                  </td>
                  <td className="max-w-[140px] break-words px-3 py-3 text-ink xl:px-4">
                    {getRefName(tx.walletId)}
                  </td>
                  <td className="max-w-[150px] break-words px-3 py-3 font-medium text-ink xl:px-4">
                    {getRefName(tx.categoryId)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-center xl:px-4">
                    <Badge tone={tx.type === 'INCOME' ? 'income' : 'expense'}>
                      {tx.type === 'INCOME' ? 'Thu' : 'Chi'}
                    </Badge>
                  </td>
                  <td
                    className={`max-w-[170px] break-words px-3 py-3 text-right font-mono font-semibold tabular-nums xl:px-4 ${
                      tx.type === 'INCOME' ? 'text-brand-accent' : 'text-brand-warm'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatVnd(tx.amount)}
                  </td>
                  <td className="max-w-[180px] break-words px-3 py-3 text-ink-muted xl:px-4">
                    {tx.note || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right xl:px-4">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={detailLink(tx._id)}
                        aria-label="Xem chi tiết giao dịch"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-sky-100 hover:text-sky-700 dark:hover:bg-sky-950/70 dark:hover:text-sky-300"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        aria-label="Sửa giao dịch"
                        onClick={() => {
                          setEditing(tx);
                          setFormOpen(true);
                        }}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-950/70 dark:hover:text-blue-300 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Xóa giao dịch"
                        onClick={() => setDeleting(tx)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-red-100 hover:text-status-danger dark:hover:bg-red-950/70 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}

      <TransactionFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleFormSaved}
        wallets={wallets}
        categories={categories}
        editing={editing}
        activeMonth={month}
        returnTo={currentListHref}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Xác nhận xóa giao dịch"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Bạn có chắc muốn xóa giao dịch{' '}
            <strong className="text-ink">
              {deleting ? `${getRefName(deleting.categoryId)} (${formatVnd(deleting.amount)})` : ''}
            </strong>
            ? Hành động này không thể hoàn tác.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Hủy
            </Button>
            <Button
              variant="danger"
              loading={deleteLoading}
              onClick={() => void handleDeleteConfirm()}
            >
              Xóa giao dịch
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
