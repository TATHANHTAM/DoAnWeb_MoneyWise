'use client';

import { ArrowLeft, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BudgetFormModal } from '@/components/BudgetFormModal';
import { DefaultMonthForm } from '@/components/DefaultMonthForm';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, inputBaseClass } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { Table } from '@/components/ui/Table';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import {
  formatMonthLabel,
  formatVnd,
  getRefName,
  resolveSettingsTab,
  type SettingsTab,
} from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import type { Budget, Category, CategoryType, Wallet } from '@/types';

export function SettingsClient({
  initialTab = 'wallets',
  defaultMonth,
  contextMonth,
  returnTo,
  initialWallets,
  initialCategories,
  initialBudgets,
}: {
  initialTab?: SettingsTab;
  defaultMonth: string;
  contextMonth: string;
  returnTo?: string;
  initialWallets?: Wallet[];
  initialCategories?: Category[];
  initialBudgets?: Budget[];
}) {
  const setWalletsCache = useAppStore((s) => s.setWalletsCache);
  const setCategoriesCache = useAppStore((s) => s.setCategoriesCache);
  const setBudgetsCache = useAppStore((s) => s.setBudgetsCache);
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);

  const walletVer = useAppStore((s) => s.entityVersions.wallet);
  const categoryVer = useAppStore((s) => s.entityVersions.category);
  const budgetVer = useAppStore((s) => s.entityVersions.budget);
  const allVer = useAppStore((s) => s.entityVersions.all);

  const hasSsr = Boolean(initialWallets && initialCategories && initialBudgets);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [wallets, setWallets] = useState<Wallet[]>(initialWallets ?? []);
  const [categories, setCategories] = useState<Category[]>(initialCategories ?? []);
  const [budgets, setBudgets] = useState<Budget[]>(initialBudgets ?? []);
  const [loading, setLoading] = useState(!hasSsr);
  const [revalidating, setRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Wallet modal
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletName, setWalletName] = useState('');
  const [walletBalance, setWalletBalance] = useState('0');
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletSaving, setWalletSaving] = useState(false);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<CategoryType>('EXPENSE');
  const [catError, setCatError] = useState<string | null>(null);
  const [catSaving, setCatSaving] = useState(false);

  // Budget modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  // Shared delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'wallet'; item: Wallet; label: string }
    | { kind: 'category'; item: Category; label: string }
    | { kind: 'budget'; item: Budget; label: string }
    | null
  >(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const lastReloadSignalRef = useRef(`${walletVer}:${categoryVer}:${budgetVer}:${allVer}`);

  useEffect(() => {
    if (initialWallets) setWalletsCache(initialWallets);
    if (initialCategories) setCategoriesCache(initialCategories);
    if (initialBudgets) setBudgetsCache(initialBudgets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadAll = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasSsr) setRevalidating(true);
    else setLoading(true);
    setError(null);
    try {
      const [w, c, b] = await Promise.all([
        apiFetch<Wallet[]>('/wallets', { signal: controller.signal }),
        apiFetch<Category[]>('/categories', { signal: controller.signal }),
        apiFetch<Budget[]>('/budgets', { signal: controller.signal }),
      ]);
      if (seq !== reqSeqRef.current) return;
      setWallets(w);
      setCategories(c);
      setBudgets(b);
      setWalletsCache(w);
      setCategoriesCache(c);
      setBudgetsCache(b);
    } catch (err) {
      if (controller.signal.aborted || seq !== reqSeqRef.current) return;
      setError(err instanceof ApiClientError ? err.message : 'Không thể tải thiết lập');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
        setRevalidating(false);
      }
    }
  }, [hasSsr, setWalletsCache, setCategoriesCache, setBudgetsCache]);

  // Scoped SSE / mutation revalidation
  useEffect(() => {
    const signal = `${walletVer}:${categoryVer}:${budgetVer}:${allVer}`;
    if (signal === lastReloadSignalRef.current) return;
    lastReloadSignalRef.current = signal;
    void loadAll();
  }, [walletVer, categoryVer, budgetVer, allVer, loadAll]);

  useEffect(() => {
    if (!hasSsr) {
      void loadAll();
    }
  }, [hasSsr, loadAll]);

  // Sync active tab with browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      setTab(resolveSettingsTab(sp.get('tab')));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleTabChange = (nextTab: SettingsTab) => {
    setTab(nextTab);
    setError(null);
    setFeedback(null);
    const sp = new URLSearchParams(window.location.search);
    if (nextTab === 'wallets') sp.delete('tab');
    else sp.set('tab', nextTab);
    const qs = sp.toString();
    window.history.pushState(null, '', qs ? `/settings?${qs}` : '/settings');
  };

  const openWalletForm = (w: Wallet | null) => {
    setEditingWallet(w);
    setWalletName(w?.name ?? '');
    setWalletBalance(String(w?.initialBalance ?? 0));
    setWalletError(null);
    setWalletModalOpen(true);
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (walletSaving) return;
    setWalletError(null);
    const trimmed = walletName.trim();
    if (!trimmed) {
      setWalletError('Tên ví không được để trống');
      return;
    }
    if (!/^\d+$/.test(walletBalance.trim())) {
      setWalletError('Số dư đầu kỳ phải là số nguyên không âm');
      return;
    }
    setWalletSaving(true);
    try {
      const payload = { name: trimmed, initialBalance: Number(walletBalance.trim()) };
      if (editingWallet) {
        await apiFetch(`/wallets/${editingWallet._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback('Đã cập nhật ví.');
      } else {
        await apiFetch('/wallets', { method: 'POST', body: JSON.stringify(payload) });
        setFeedback('Đã thêm ví mới.');
      }
      setWalletModalOpen(false);
      markEntityChanged('wallet');
    } catch (err) {
      setWalletError(err instanceof ApiClientError ? err.message : 'Không thể lưu ví');
    } finally {
      setWalletSaving(false);
    }
  };

  const openCategoryForm = (c: Category | null) => {
    setEditingCat(c);
    setCatName(c?.name ?? '');
    setCatType(c?.type ?? 'EXPENSE');
    setCatError(null);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catSaving) return;
    setCatError(null);
    const trimmed = catName.trim();
    if (!trimmed) {
      setCatError('Tên danh mục không được để trống');
      return;
    }
    setCatSaving(true);
    try {
      const payload = { name: trimmed, type: catType };
      if (editingCat) {
        await apiFetch(`/categories/${editingCat._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback('Đã cập nhật danh mục.');
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });
        setFeedback('Đã thêm danh mục mới.');
      }
      setCatModalOpen(false);
      markEntityChanged('category');
    } catch (err) {
      setCatError(err instanceof ApiClientError ? err.message : 'Không thể lưu danh mục');
    } finally {
      setCatSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;

    setDeleteLoading(true);
    setError(null);
    setFeedback(null);
    setDeleteTarget(null);

    if (target.kind === 'wallet') {
      setWallets((prev) => prev.filter((x) => x._id !== target.item._id));
    } else if (target.kind === 'category') {
      setCategories((prev) => prev.filter((x) => x._id !== target.item._id));
    } else {
      setBudgets((prev) => prev.filter((x) => x._id !== target.item._id));
    }

    try {
      const endpoint =
        target.kind === 'wallet'
          ? `/wallets/${target.item._id}`
          : target.kind === 'category'
            ? `/categories/${target.item._id}`
            : `/budgets/${target.item._id}`;
      await apiFetch(endpoint, { method: 'DELETE' });
      markEntityChanged(target.kind);
      setFeedback(`Đã xóa ${target.label}.`);
    } catch (err) {
      // Targeted rollback: restore only the failed item so concurrent additions are preserved
      if (target.kind === 'wallet') {
        setWallets((prev) =>
          prev.some((x) => x._id === target.item._id) ? prev : [...prev, target.item]
        );
      } else if (target.kind === 'category') {
        setCategories((prev) =>
          prev.some((x) => x._id === target.item._id) ? prev : [...prev, target.item]
        );
      } else {
        setBudgets((prev) =>
          prev.some((x) => x._id === target.item._id) ? prev : [...prev, target.item]
        );
      }
      setError(err instanceof ApiClientError ? err.message : 'Không thể xóa mục này');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="animate-fade-up rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">Thiết lập tài chính</h1>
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
              Quản lý ví tiền, danh mục thu chi và hạn mức ngân sách theo tháng.
            </p>
          </div>
          {returnTo && (
            <Link
              href={returnTo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-muted px-3 py-2 text-xs font-semibold text-ink hover:border-brand-primary hover:text-brand-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Quay lại
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {feedback}
        </p>
      )}
      {error && <ErrorState message={error} onRetry={() => void loadAll()} />}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Danh mục thiết lập"
        className="flex flex-wrap gap-2 border-b border-surface-border pb-3"
      >
        {(
          [
            { key: 'wallets', label: `Ví tiền (${wallets.length})` },
            { key: 'categories', label: `Danh mục (${categories.length})` },
            { key: 'budgets', label: `Ngân sách (${budgets.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => handleTabChange(t.key)}
            className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold transition-all cursor-pointer ${
              tab === t.key
                ? 'bg-brand-gradient text-white shadow-glow'
                : 'border border-surface-border bg-surface-card text-ink-muted hover:border-blue-400/70 hover:text-brand-primary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState label="Đang tải thiết lập..." />
      ) : tab === 'wallets' ? (
        <section className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => openWalletForm(null)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm ví
            </Button>
          </div>
          {wallets.length === 0 ? (
            <EmptyState
              title="Chưa có ví tiền"
              description="Tạo ví tiền mặt hoặc tài khoản ngân hàng đầu tiên."
            />
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                {wallets.map((w) => (
                  <div
                    key={w._id}
                    className="space-y-2 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card"
                  >
                    <p className="break-words font-semibold text-ink">{w.name}</p>
                    <p className="break-words font-mono text-base font-bold tabular-nums text-ink">
                      {formatVnd(w.initialBalance)}
                    </p>
                    <div className="flex justify-end gap-2 border-t border-surface-border pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Sửa ví ${w.name}`}
                        onClick={() => openWalletForm(w)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Sửa
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Xóa ví ${w.name}`}
                        onClick={() =>
                          setDeleteTarget({ kind: 'wallet', item: w, label: `ví "${w.name}"` })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-status-danger" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden lg:block">
                <Table
                  headers={[
                    { label: 'Tên ví' },
                    { label: 'Số dư đầu kỳ', align: 'right' },
                    { label: 'Thao tác', align: 'right' },
                  ]}
                >
                  {wallets.map((w) => (
                    <tr key={w._id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="max-w-[280px] break-words px-4 py-3 font-medium text-ink">
                        {w.name}
                      </td>
                      <td className="max-w-[240px] break-words px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {formatVnd(w.initialBalance)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            aria-label={`Sửa ví ${w.name}`}
                            onClick={() => openWalletForm(w)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-950/70 dark:hover:text-blue-300 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa ví ${w.name}`}
                            onClick={() =>
                              setDeleteTarget({ kind: 'wallet', item: w, label: `ví "${w.name}"` })
                            }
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
        </section>
      ) : tab === 'categories' ? (
        <section className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => openCategoryForm(null)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm danh mục
            </Button>
          </div>
          {categories.length === 0 ? (
            <EmptyState
              title="Chưa có danh mục"
              description="Thêm các danh mục thu và chi để phân loại giao dịch."
            />
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                {categories.map((c) => (
                  <div
                    key={c._id}
                    className="space-y-2 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="break-words font-semibold text-ink">{c.name}</p>
                      <Badge tone={c.type === 'INCOME' ? 'income' : 'expense'}>
                        {c.type === 'INCOME' ? 'Thu nhập' : 'Chi tiêu'}
                      </Badge>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-surface-border pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Sửa danh mục ${c.name}`}
                        onClick={() => openCategoryForm(c)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Sửa
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Xóa danh mục ${c.name}`}
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'category',
                            item: c,
                            label: `danh mục "${c.name}"`,
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-status-danger" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden lg:block">
                <Table
                  headers={[
                    { label: 'Tên danh mục' },
                    { label: 'Loại', align: 'center' },
                    { label: 'Thao tác', align: 'right' },
                  ]}
                >
                  {categories.map((c) => (
                    <tr key={c._id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="max-w-[280px] break-words px-4 py-3 font-medium text-ink">
                        {c.name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center">
                        <Badge tone={c.type === 'INCOME' ? 'income' : 'expense'}>
                          {c.type === 'INCOME' ? 'Thu nhập' : 'Chi tiêu'}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            aria-label={`Sửa danh mục ${c.name}`}
                            onClick={() => openCategoryForm(c)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-950/70 dark:hover:text-blue-300 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa danh mục ${c.name}`}
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'category',
                                item: c,
                                label: `danh mục "${c.name}"`,
                              })
                            }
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
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              Tháng đang xem khi tạo mới: <strong className="text-ink">{formatMonthLabel(contextMonth)}</strong>
            </p>
            <Button
              size="sm"
              onClick={() => {
                setEditingBudget(null);
                setBudgetModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm hạn mức
            </Button>
          </div>
          {budgets.length === 0 ? (
            <EmptyState
              title="Chưa có hạn mức ngân sách"
              description="Đặt hạn mức theo tháng cho từng danh mục chi để nhận cảnh báo 80/100/110%."
            />
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                {budgets.map((b) => (
                  <div
                    key={b._id}
                    className="space-y-2 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-ink">
                          {getRefName(b.categoryId)}
                        </p>
                        <p className="text-xs text-ink-muted">{formatMonthLabel(b.month)}</p>
                      </div>
                    </div>
                    <p className="break-words font-mono text-base font-bold tabular-nums text-ink">
                      {formatVnd(b.limit)}
                    </p>
                    <div className="flex justify-end gap-2 border-t border-surface-border pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Sửa ngân sách ${getRefName(b.categoryId)}`}
                        onClick={() => {
                          setEditingBudget(b);
                          setBudgetModalOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Sửa
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Xóa ngân sách ${getRefName(b.categoryId)}`}
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'budget',
                            item: b,
                            label: `hạn mức "${getRefName(b.categoryId)}" (${b.month})`,
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-status-danger" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden lg:block">
                <Table
                  headers={[
                    { label: 'Danh mục chi' },
                    { label: 'Tháng', align: 'center' },
                    { label: 'Hạn mức', align: 'right' },
                    { label: 'Thao tác', align: 'right' },
                  ]}
                >
                  {budgets.map((b) => (
                    <tr key={b._id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="max-w-[240px] break-words px-4 py-3 font-medium text-ink">
                        {getRefName(b.categoryId)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center text-ink-muted">
                        {formatMonthLabel(b.month)}
                      </td>
                      <td className="max-w-[220px] break-words px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {formatVnd(b.limit)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            aria-label={`Sửa ngân sách ${getRefName(b.categoryId)}`}
                            onClick={() => {
                              setEditingBudget(b);
                              setBudgetModalOpen(true);
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-950/70 dark:hover:text-blue-300 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa ngân sách ${getRefName(b.categoryId)}`}
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'budget',
                                item: b,
                                label: `hạn mức "${getRefName(b.categoryId)}" (${b.month})`,
                              })
                            }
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
        </section>
      )}

      {/* Default month preference placed below management tabs */}
      <DefaultMonthForm initialMonth={defaultMonth} />

      {/* Wallet Modal */}
      <Modal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        title={editingWallet ? 'Chỉnh sửa ví' : 'Thêm ví mới'}
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveWallet(e)} className="space-y-4">
          {walletError && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-xs font-medium text-status-danger dark:bg-red-950/60"
            >
              {walletError}
            </p>
          )}
          <Field id="wallet-name" label="Tên ví" required>
            <input
              id="wallet-name"
              type="text"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              placeholder="Ví dụ: Ví tiền mặt"
              className={inputBaseClass}
            />
          </Field>
          <Field id="wallet-balance" label="Số dư đầu kỳ (VND)" required>
            <input
              id="wallet-balance"
              type="text"
              inputMode="numeric"
              value={walletBalance}
              onChange={(e) => setWalletBalance(e.target.value)}
              className={`${inputBaseClass} font-mono tabular-nums`}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setWalletModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={walletSaving}>
              Lưu ví
            </Button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới'}
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-4">
          {catError && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-xs font-medium text-status-danger dark:bg-red-950/60"
            >
              {catError}
            </p>
          )}
          <Field id="cat-name" label="Tên danh mục" required>
            <input
              id="cat-name"
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Ví dụ: Ăn uống"
              className={inputBaseClass}
            />
          </Field>
          <Field id="cat-type" label="Loại danh mục" required>
            <select
              id="cat-type"
              value={catType}
              onChange={(e) => setCatType(e.target.value as CategoryType)}
              className={inputBaseClass}
            >
              <option value="EXPENSE">Chi tiêu</option>
              <option value="INCOME">Thu nhập</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={catSaving}>
              Lưu danh mục
            </Button>
          </div>
        </form>
      </Modal>

      {/* Budget Modal */}
      <BudgetFormModal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        onSaved={() => {
          markEntityChanged('budget');
          setFeedback(editingBudget ? 'Đã cập nhật hạn mức.' : 'Đã tạo hạn mức mới.');
        }}
        categories={categories}
        existingBudgets={budgets}
        defaultMonth={defaultMonth}
        contextMonth={contextMonth}
        editing={editingBudget}
      />

      {/* Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác nhận xóa"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Bạn có chắc muốn xóa <strong className="text-ink">{deleteTarget?.label}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button variant="danger" loading={deleteLoading} onClick={() => void handleConfirmDelete()}>
              Xóa
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
