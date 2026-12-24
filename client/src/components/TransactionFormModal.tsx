'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import {
  formatVnd,
  getDefaultTransactionDateForMonth,
  getRefId,
  getVietnamToday,
} from '@/lib/format';
import { buildTransactionSchema, HIGH_VALUE_THRESHOLD } from '@/lib/validation';
import { useAppStore } from '@/store/useAppStore';
import type { Category, CategoryType, Summary, Transaction, Wallet } from '@/types';
import { Button } from './ui/Button';
import { ErrorSummary, type ErrorSummaryItem } from './ui/ErrorSummary';
import { Field, inputBaseClass } from './ui/Field';
import { Modal } from './ui/Modal';

export { buildTransactionSchema };

type TransactionFormValues = {
  type: CategoryType;
  walletId: string;
  categoryId: string;
  amount: string;
  date: string;
  note?: string;
};

interface ImpactPreview {
  status: 'idle' | 'checking' | 'ok' | 'warning' | 'reached' | 'exceeded' | 'none';
  message?: string;
}

export function TransactionFormModal({
  open,
  onClose,
  onSaved,
  wallets,
  categories,
  editing,
  activeMonth,
  returnTo,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (saved?: Transaction) => void;
  wallets: Wallet[];
  categories: Category[];
  editing: Transaction | null;
  activeMonth?: string;
  returnTo?: string;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [dateNotice, setDateNotice] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactPreview>({ status: 'idle' });
  const submittingRef = useRef(false);
  const budgetVersion = useAppStore((s) => s.entityVersions.budget);
  const txVersion = useAppStore((s) => s.entityVersions.transaction);
  const schema = buildTransactionSchema(categories);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: 'EXPENSE',
      walletId: '',
      categoryId: '',
      amount: '',
      date: getVietnamToday(),
      note: '',
    },
  });

  const selectedType = watch('type');
  const selectedCategoryId = watch('categoryId');
  const amountValue = watch('amount');
  const dateValue = watch('date');
  const filteredCategories = categories.filter((c) => c.type === selectedType);

  const parsedAmount = /^\d+$/.test((amountValue ?? '').trim()) ? Number(amountValue.trim()) : 0;
  const requiresHighValueNote = parsedAmount >= HIGH_VALUE_THRESHOLD;

  const missingWallet = wallets.length === 0;
  const missingCategoryForType = filteredCategories.length === 0;
  const returnQuery = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : '';

  useEffect(() => {
    if (!open) {
      setImpact({ status: 'idle' });
      setDateNotice(null);
      submittingRef.current = false;
      return;
    }
    setServerError(null);
    if (editing) {
      setDateNotice(null);
      reset({
        type: editing.type,
        walletId: getRefId(editing.walletId),
        categoryId: getRefId(editing.categoryId),
        amount: String(editing.amount),
        date: editing.date,
        note: editing.note ?? '',
      });
    } else {
      const defaultDate = getDefaultTransactionDateForMonth(activeMonth ?? '');
      setDateNotice(defaultDate.notice ?? null);
      const defaultExpenseCat = categories.find((c) => c.type === 'EXPENSE');
      reset({
        type: 'EXPENSE',
        walletId: wallets[0]?._id ?? '',
        categoryId: defaultExpenseCat?._id ?? '',
        amount: '',
        date: defaultDate.date,
        note: '',
      });
    }
  }, [open, editing, wallets, categories, activeMonth, reset]);

  // Async server-side budget impact preview (debounced, race-safe, refreshes when budgets/txs change)
  useEffect(() => {
    if (
      !open ||
      selectedType !== 'EXPENSE' ||
      !selectedCategoryId ||
      parsedAmount <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateValue ?? '')
    ) {
      setImpact({ status: 'idle' });
      return;
    }

    const month = dateValue.slice(0, 7);
    let cancelled = false;
    setImpact({ status: 'checking', message: 'Đang kiểm tra ảnh hưởng ngân sách...' });

    const timer = setTimeout(() => {
      void apiFetch<Summary>(`/summary?month=${encodeURIComponent(month)}`)
        .then((summary) => {
          if (cancelled) return;
          const progress = summary.budgetProgress.find(
            (b) => b.categoryId === selectedCategoryId
          );
          if (!progress) {
            setImpact({
              status: 'none',
              message: `Danh mục này chưa đặt hạn mức trong tháng ${month}.`,
            });
            return;
          }
          const sameBucket =
            editing &&
            editing.type === 'EXPENSE' &&
            getRefId(editing.categoryId) === selectedCategoryId &&
            editing.date.slice(0, 7) === month;
          const baseSpent = sameBucket
            ? Math.max(0, progress.spent - editing.amount)
            : progress.spent;
          const projected = baseSpent + parsedAmount;
          const rawPct = Math.round((projected / progress.limit) * 100);
          const percent =
            projected < progress.limit
              ? Math.min(99, rawPct)
              : projected === progress.limit
                ? 100
                : Math.max(101, rawPct);
          const diff = projected - progress.limit;

          if (projected > progress.limit) {
            setImpact({
              status: 'exceeded',
              message: `Dự kiến sau giao dịch: ${percent}% hạn mức ${progress.categoryName} (vượt ${formatVnd(diff)}).`,
            });
          } else if (projected === progress.limit) {
            setImpact({
              status: 'reached',
              message: `Dự kiến sau giao dịch: đạt đúng 100% hạn mức ${progress.categoryName}.`,
            });
          } else if (projected * 100 >= progress.limit * 80) {
            setImpact({
              status: 'warning',
              message: `Dự kiến sau giao dịch: cảnh báo ${percent}% hạn mức ${progress.categoryName}.`,
            });
          } else {
            setImpact({
              status: 'ok',
              message: `Trong hạn mức: ${percent}% ${progress.categoryName} (còn ${formatVnd(progress.limit - projected)}).`,
            });
          }
        })
        .catch(() => {
          if (!cancelled) setImpact({ status: 'idle' });
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, selectedType, selectedCategoryId, parsedAmount, dateValue, editing, budgetVersion, txVersion]);

  const handleTypeChange = (nextType: CategoryType) => {
    setValue('type', nextType, { shouldValidate: false });
    const firstMatch = categories.find((c) => c.type === nextType);
    setValue('categoryId', firstMatch?._id ?? '', { shouldValidate: false });
  };

  const onSubmit = async (values: TransactionFormValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setServerError(null);
    try {
      const payload = {
        type: values.type,
        walletId: values.walletId,
        categoryId: values.categoryId,
        amount: Number(values.amount.trim()),
        date: values.date,
        note: values.note?.trim() ?? '',
      };
      const saved = editing
        ? await apiFetch<Transaction>(`/transactions/${editing._id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<Transaction>('/transactions', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.details) {
          for (const [field, message] of Object.entries(err.details)) {
            if (['type', 'walletId', 'categoryId', 'amount', 'date', 'note'].includes(field)) {
              setError(field as keyof TransactionFormValues, { type: 'server', message });
            }
          }
        }
        setServerError(err.message);
      } else {
        setServerError('Không thể lưu giao dịch, vui lòng thử lại');
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const summaryErrors: ErrorSummaryItem[] = Object.entries(errors)
    .filter(([, e]) => Boolean(e?.message))
    .map(([key, e]) => ({
      fieldId: `tx-${key}`,
      message: e!.message as string,
    }));

  const impactClass =
    impact.status === 'exceeded'
      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200'
      : impact.status === 'reached'
        ? 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-200'
        : impact.status === 'warning'
          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200'
          : impact.status === 'ok'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200'
            : 'border-surface-border bg-surface-muted/70 text-ink-muted';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch mới'}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} formError={serverError} />

        {dateNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{dateNotice}</span>
          </div>
        )}

        {(missingWallet || missingCategoryForType) && (
          <div className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100">
            {missingWallet && (
              <p>
                Bạn chưa có ví tiền nào.{' '}
                <Link
                  href={`/settings?tab=wallets${returnQuery}`}
                  className="font-bold underline hover:text-amber-800 dark:hover:text-amber-200"
                >
                  Tạo ví đầu tiên
                </Link>
              </p>
            )}
            {missingCategoryForType && (
              <p>
                Chưa có danh mục {selectedType === 'EXPENSE' ? 'chi tiêu' : 'thu nhập'}.{' '}
                <Link
                  href={`/settings?tab=categories${returnQuery}`}
                  className="font-bold underline hover:text-amber-800 dark:hover:text-amber-200"
                >
                  Tạo danh mục
                </Link>
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-ink">Loại giao dịch</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Loại giao dịch">
            {(['EXPENSE', 'INCOME'] as const).map((t) => {
              const active = selectedType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? t === 'EXPENSE'
                        ? 'border-orange-400 bg-orange-50 text-orange-800 shadow-sm dark:border-orange-600 dark:bg-orange-950/60 dark:text-orange-200'
                        : 'border-emerald-400 bg-emerald-50 text-emerald-800 shadow-sm dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'border-surface-border bg-surface-card text-ink-muted hover:bg-surface-muted'
                  }`}
                >
                  {t === 'EXPENSE' ? 'Chi tiêu' : 'Thu nhập'}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="tx-walletId" label="Ví" required error={errors.walletId?.message}>
            <select
              id="tx-walletId"
              className={inputBaseClass}
              aria-invalid={Boolean(errors.walletId)}
              aria-describedby={errors.walletId ? 'tx-walletId-error' : undefined}
              {...register('walletId')}
            >
              <option value="">-- Chọn ví --</option>
              {wallets.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>

          <Field id="tx-categoryId" label="Danh mục" required error={errors.categoryId?.message}>
            <select
              id="tx-categoryId"
              className={inputBaseClass}
              aria-invalid={Boolean(errors.categoryId)}
              aria-describedby={errors.categoryId ? 'tx-categoryId-error' : undefined}
              {...register('categoryId')}
            >
              <option value="">-- Chọn danh mục --</option>
              {filteredCategories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="tx-amount"
            label="Số tiền (VND)"
            required
            error={errors.amount?.message}
            hint={
              requiresHighValueNote
                ? 'Khoản lớn (≥ 10tr): bắt buộc nhập ghi chú'
                : 'Chỉ nhập số nguyên dương'
            }
          >
            <input
              id="tx-amount"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 30000"
              className={`${inputBaseClass} font-mono tabular-nums`}
              aria-invalid={Boolean(errors.amount)}
              aria-describedby={errors.amount ? 'tx-amount-error' : 'tx-amount-hint'}
              {...register('amount')}
            />
          </Field>

          <Field id="tx-date" label="Ngày giao dịch" required error={errors.date?.message}>
            <input
              id="tx-date"
              type="date"
              max={getVietnamToday()}
              className={inputBaseClass}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={errors.date ? 'tx-date-error' : undefined}
              {...register('date')}
            />
          </Field>
        </div>

        {impact.status !== 'idle' && impact.message && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${impactClass}`}
          >
            {impact.status === 'checking' ? (
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : impact.status === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{impact.message}</span>
          </div>
        )}

        <Field
          id="tx-note"
          label="Ghi chú"
          required={requiresHighValueNote}
          hint={
            requiresHighValueNote
              ? 'Bắt buộc tối thiểu 5 ký tự cho giao dịch ≥ 10.000.000 đ'
              : undefined
          }
          error={errors.note?.message}
        >
          <input
            id="tx-note"
            type="text"
            maxLength={200}
            placeholder="Ví dụ: Ăn trưa văn phòng"
            className={inputBaseClass}
            aria-invalid={Boolean(errors.note)}
            aria-describedby={errors.note ? 'tx-note-error' : requiresHighValueNote ? 'tx-note-hint' : undefined}
            {...register('note')}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            loading={isSubmitting}
            disabled={missingWallet || missingCategoryForType}
          >
            {editing ? 'Lưu thay đổi' : 'Thêm giao dịch'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
