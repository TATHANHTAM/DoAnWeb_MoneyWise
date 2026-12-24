'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { formatMonthLabel, getRefId, getVietnamCurrentMonth } from '@/lib/format';
import {
  buildBudgetSchema,
  isWithinBudgetMonthRange,
  MAX_BUDGET_MONTHS_OFFSET,
} from '@/lib/validation';
import type { Budget, Category } from '@/types';
import { Button } from './ui/Button';
import { ErrorSummary, type ErrorSummaryItem } from './ui/ErrorSummary';
import { Field, inputBaseClass } from './ui/Field';
import { Modal } from './ui/Modal';

export { buildBudgetSchema };

type BudgetFormValues = {
  categoryId: string;
  month: string;
  limit: string;
};

type AsyncCheckState = 'idle' | 'checking' | 'ok' | 'duplicate';

export function BudgetFormModal({
  open,
  onClose,
  onSaved,
  categories,
  existingBudgets,
  defaultMonth,
  contextMonth,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (saved?: Budget) => void;
  categories: Category[];
  existingBudgets: Budget[];
  defaultMonth: string;
  contextMonth?: string;
  editing: Budget | null;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [monthNotice, setMonthNotice] = useState<string | null>(null);
  const [asyncStatus, setAsyncStatus] = useState<AsyncCheckState>('idle');
  const submittingRef = useRef(false);
  const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');
  const schema = buildBudgetSchema(expenseCategories, existingBudgets, editing?._id);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      categoryId: '',
      month: defaultMonth || getVietnamCurrentMonth(),
      limit: '',
    },
  });

  const selectedCategoryId = watch('categoryId');
  const selectedMonth = watch('month');

  useEffect(() => {
    if (!open) {
      setAsyncStatus('idle');
      setMonthNotice(null);
      submittingRef.current = false;
      return;
    }
    setServerError(null);
    if (editing) {
      setMonthNotice(null);
      reset({
        categoryId: getRefId(editing.categoryId),
        month: editing.month,
        limit: String(editing.limit),
      });
    } else {
      const requested = contextMonth || defaultMonth || getVietnamCurrentMonth();
      const current = getVietnamCurrentMonth();
      if (isWithinBudgetMonthRange(requested, current)) {
        setMonthNotice(null);
        reset({
          categoryId: expenseCategories[0]?._id ?? '',
          month: requested,
          limit: '',
        });
      } else {
        const fallback = isWithinBudgetMonthRange(defaultMonth, current) ? defaultMonth : current;
        setMonthNotice(
          `Tháng ${formatMonthLabel(requested)} nằm ngoài phạm vi cho phép (±${MAX_BUDGET_MONTHS_OFFSET} tháng so với hiện tại). Đã tạm điền ${formatMonthLabel(fallback)}.`
        );
        reset({
          categoryId: expenseCategories[0]?._id ?? '',
          month: fallback,
          limit: '',
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultMonth, contextMonth, reset]);

  // Async server duplicate verification (debounced, race-safe)
  useEffect(() => {
    if (
      !open ||
      !selectedCategoryId ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth ?? '')
    ) {
      setAsyncStatus('idle');
      return;
    }

    let cancelled = false;
    setAsyncStatus('checking');

    const timer = setTimeout(() => {
      void apiFetch<Budget[]>(`/budgets?month=${encodeURIComponent(selectedMonth)}`)
        .then((list) => {
          if (cancelled) return;
          const dup = list.find(
            (b) =>
              b._id !== editing?._id &&
              getRefId(b.categoryId) === selectedCategoryId &&
              b.month === selectedMonth
          );
          if (dup) {
            setAsyncStatus('duplicate');
            setError('categoryId', {
              type: 'manual',
              message: 'Danh mục này đã có hạn mức trên máy chủ trong tháng đã chọn',
            });
          } else {
            setAsyncStatus('ok');
            clearErrors('categoryId');
          }
        })
        .catch(() => {
          if (!cancelled) setAsyncStatus('idle');
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, selectedCategoryId, selectedMonth, editing, setError, clearErrors]);

  const onSubmit = async (values: BudgetFormValues) => {
    if (submittingRef.current) return;
    setServerError(null);
    if (asyncStatus === 'duplicate') {
      setError('categoryId', {
        type: 'manual',
        message: 'Danh mục này đã có hạn mức trên máy chủ trong tháng đã chọn',
      });
      return;
    }
    submittingRef.current = true;
    try {
      const payload = {
        categoryId: values.categoryId,
        month: values.month,
        limit: Number(values.limit.trim()),
      };
      const saved = editing
        ? await apiFetch<Budget>(`/budgets/${editing._id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<Budget>('/budgets', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.details) {
          for (const [field, message] of Object.entries(err.details)) {
            if (['categoryId', 'month', 'limit'].includes(field)) {
              setError(field as keyof BudgetFormValues, { type: 'server', message });
            }
          }
        }
        setServerError(err.message);
      } else {
        setServerError('Không thể lưu ngân sách');
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const summaryErrors: ErrorSummaryItem[] = Object.entries(errors)
    .filter(([, e]) => Boolean(e?.message))
    .map(([key, e]) => ({
      fieldId: `budget-${key}`,
      message: e!.message as string,
    }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Chỉnh sửa hạn mức ngân sách' : 'Thêm hạn mức ngân sách'}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} formError={serverError} />

        {monthNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{monthNotice}</span>
          </div>
        )}

        <Field
          id="budget-categoryId"
          label="Danh mục chi tiêu"
          required
          error={errors.categoryId?.message}
        >
          <select
            id="budget-categoryId"
            className={inputBaseClass}
            aria-invalid={Boolean(errors.categoryId)}
            aria-describedby={errors.categoryId ? 'budget-categoryId-error' : undefined}
            {...register('categoryId')}
          >
            <option value="">-- Chọn danh mục chi --</option>
            {expenseCategories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        {asyncStatus !== 'idle' && (
          <p
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              asyncStatus === 'duplicate'
                ? 'text-status-danger'
                : asyncStatus === 'ok'
                  ? 'text-brand-accent'
                  : 'text-ink-muted'
            }`}
          >
            {asyncStatus === 'checking' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Đang kiểm tra trùng hạn mức...
              </>
            )}
            {asyncStatus === 'ok' && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hợp lệ — chưa có hạn mức trùng
              </>
            )}
            {asyncStatus === 'duplicate' && (
              <>
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Trùng hạn mức trong tháng đã chọn
              </>
            )}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="budget-month" label="Tháng áp dụng" required error={errors.month?.message}>
            <input
              id="budget-month"
              type="month"
              className={inputBaseClass}
              aria-invalid={Boolean(errors.month)}
              aria-describedby={errors.month ? 'budget-month-error' : undefined}
              {...register('month')}
            />
          </Field>

          <Field
            id="budget-limit"
            label="Hạn mức (VND)"
            required
            hint="Tối thiểu 10.000 đ, bội số 1.000 đ"
            error={errors.limit?.message}
          >
            <input
              id="budget-limit"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 100000"
              className={`${inputBaseClass} font-mono tabular-nums`}
              aria-invalid={Boolean(errors.limit)}
              aria-describedby={errors.limit ? 'budget-limit-error' : 'budget-limit-hint'}
              {...register('limit')}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            loading={isSubmitting}
            disabled={asyncStatus === 'duplicate' || expenseCategories.length === 0}
          >
            {editing ? 'Lưu thay đổi' : 'Tạo hạn mức'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
