'use client';

import { ExternalLink, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { formatDateVn, formatVnd, getRefName } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import type { Transaction } from '@/types';

export function TransactionQuickViewModal({
  transaction,
  backHref = '/transactions',
}: {
  transaction: Transaction;
  backHref?: string;
}) {
  const router = useRouter();
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);

  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIncome = transaction.type === 'INCOME';

  const closeModal = () => {
    router.back();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/transactions/${transaction._id}`, { method: 'DELETE' });
      markEntityChanged('transaction');
      router.back();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể xóa giao dịch');
      setDeleting(false);
    }
  };

  const fullDetailHref = `/transactions/${transaction._id}${
    backHref ? `?from=${encodeURIComponent(backHref)}` : ''
  }`;

  return (
    <Modal open onClose={closeModal} title="Xem nhanh giao dịch" size="md">
      <div className="space-y-5">
        <div
          className={`rounded-2xl p-5 text-white ${
            isIncome ? 'bg-emerald-700' : 'bg-orange-700'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                Chi tiết giao dịch
              </p>
              <h3 className="mt-1 break-words text-xl font-extrabold text-white">
                {getRefName(transaction.categoryId)}
              </h3>
            </div>
            <Badge
              tone={isIncome ? 'income' : 'expense'}
              className="border-white/40 bg-white/95 dark:bg-white/95 dark:text-slate-900"
            >
              {isIncome ? 'Thu nhập' : 'Chi tiêu'}
            </Badge>
          </div>
          <p className="mt-3 break-words font-mono text-2xl font-bold tabular-nums text-white sm:text-3xl">
            {isIncome ? '+' : '-'}
            {formatVnd(transaction.amount)}
          </p>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-surface-border bg-surface-muted p-3">
            <dt className="text-xs font-medium text-ink-muted">Ví sử dụng</dt>
            <dd className="mt-1 break-words text-sm font-bold text-ink">
              {getRefName(transaction.walletId)}
            </dd>
          </div>
          <div className="rounded-xl border border-surface-border bg-surface-muted p-3">
            <dt className="text-xs font-medium text-ink-muted">Ngày giao dịch</dt>
            <dd className="mt-1 text-sm font-bold text-ink">
              {formatDateVn(transaction.date)}
            </dd>
          </div>
          <div className="rounded-xl border border-surface-border bg-surface-muted p-3 sm:col-span-2">
            <dt className="text-xs font-medium text-ink-muted">Ghi chú</dt>
            <dd className="mt-1 break-words text-sm text-ink">
              {transaction.note || 'Không có ghi chú'}
            </dd>
          </div>
          <div className="rounded-xl border border-surface-border bg-surface-muted p-3 sm:col-span-2">
            <dt className="text-xs font-medium text-ink-muted">Mã giao dịch</dt>
            <dd className="mt-1 break-all font-mono text-xs text-ink-muted">{transaction._id}</dd>
          </div>
        </dl>

        {error && (
          <p role="alert" className="text-sm font-medium text-status-danger">
            {error}
          </p>
        )}

        {confirming ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-800/70 dark:bg-red-950/40">
            <span className="text-xs font-semibold text-red-900 dark:text-red-200">
              Xác nhận xóa vĩnh viễn giao dịch này?
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                Hủy
              </Button>
              <Button variant="danger" size="sm" loading={deleting} onClick={() => void handleDelete()}>
                Xóa ngay
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-border pt-4">
            <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Xóa
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={closeModal}>
                Đóng
              </Button>
              {/* Native anchor triggers a hard navigation to the standalone SSR detail page */}
              <a
                href={fullDetailHref}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Mở trang đầy đủ
              </a>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
