'use client';

import { AlertTriangle, LayoutDashboard, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function PrivateError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-lg space-y-4 border-red-200 bg-red-50/60 py-10 text-center dark:border-red-800/70 dark:bg-red-950/30">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-status-danger dark:bg-red-950/80">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-ink">Không thể tải nội dung trang</h2>
        <p className="text-sm text-ink-muted">
          {error.message || 'Đã xảy ra lỗi khi tải dữ liệu từ máy chủ.'}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2.5 pt-1">
        <Button size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
        <Link href="/dashboard" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          Về Tổng quan
        </Link>
      </div>
    </Card>
  );
}
