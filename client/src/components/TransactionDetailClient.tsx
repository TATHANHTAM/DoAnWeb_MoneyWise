'use client';

import { ArrowLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { formatDateVn, formatVnd, getRefName } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import type { Transaction } from '@/types';

export function TransactionDetailClient({
  transaction,
  backHref = '/transactions',
}: {
  transaction: Transaction;
  backHref?: string;
}) {
  const router = useRouter();
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/transactions/${transaction._id}`, { method: 'DELETE' });
      markEntityChanged('transaction');
      router.replace(backHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể xóa giao dịch');
      setDeleting(false);
    }
  };

  const isIncome = transaction.type === 'INCOME';
  const backLabel = backHref.startsWith('/dashboard')
    ? 'Quay lại tổng quan'
    : 'Quay lại sổ giao dịch';

  return (
    <div className="mx-auto max-w-2xl animate-fade-up space-y-5">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted transition-colors hover:text-brand-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {backLabel}
      </Link>

      <Card className="overflow-hidden p-0">
        <div
          className={`p-6 text-white ${
            isIncome ? 'bg-emerald-700' : 'bg-orange-700'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                Chi tiết giao dịch
              </p>
              <h1 className="mt-1 break-words text-2xl font-extrabold text-white">
                {getRefName(transaction.categoryId)}
              </h1>
            </div>
            <Badge
              tone={isIncome ? 'income' : 'expense'}
              className="border-white/40 bg-white/95 dark:bg-white/95 dark:text-slate-900"
            >
              {isIncome ? 'Thu nhập' : 'Chi tiêu'}
            </Badge>
          </div>
          <p className="mt-4 break-words font-mono text-2xl font-bold tabular-nums text-white sm:text-3xl">
            {isIncome ? '+' : '-'}
            {formatVnd(transaction.amount)}
          </p>
        </div>

        <div className="space-y-6 p-6">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-surface-border bg-surface-muted/70 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">Ví sử dụng</dt>
              <dd className="mt-1 break-words text-sm font-bold text-ink">
                {getRefName(transaction.walletId)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-border bg-surface-muted/70 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">Ngày giao dịch</dt>
              <dd className="mt-1 text-sm font-bold text-ink">
                {formatDateVn(transaction.date)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-border bg-surface-muted/40 p-3.5 sm:col-span-2">
              <dt className="text-xs font-medium text-ink-muted">Ghi chú</dt>
              <dd className="mt-1 break-words text-sm text-ink">
                {transaction.note || 'Không có ghi chú'}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-border bg-surface-muted/40 p-3.5 sm:col-span-2">
              <dt className="text-xs font-medium text-ink-muted">Mã giao dịch</dt>
              <dd className="mt-1 break-all font-mono text-xs text-ink-muted">
                {transaction._id}
              </dd>
            </div>
          </dl>

          {error && (
            <p role="alert" className="text-sm font-medium text-status-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Xóa giao dịch
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Xác nhận xóa giao dịch"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Bạn có chắc muốn xóa giao dịch này khỏi sổ thu chi?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Hủy
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void handleDelete()}>
              Xóa
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
