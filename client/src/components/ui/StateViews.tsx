import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';

export function LoadingState({ label = 'Đang tải dữ liệu...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-2xl border border-surface-border bg-surface-card/95 p-6 text-ink-muted shadow-card"
      role="status"
    >
      <Loader2 className="h-6 w-6 animate-spin text-brand-primary" aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-surface-border bg-surface-card/90 px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 via-teal-100 to-amber-100 text-brand-primary dark:from-blue-950 dark:via-teal-950 dark:to-amber-950">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center text-red-900 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
    >
      <AlertTriangle className="h-6 w-6 text-status-danger" aria-hidden="true" />
      <p className="max-w-md text-sm font-medium">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
