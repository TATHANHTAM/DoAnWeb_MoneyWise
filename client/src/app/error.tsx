'use client';

import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-status-danger dark:bg-red-950/70">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-ink">Đã xảy ra lỗi ngoài ý muốn</h1>
          <p className="text-sm text-ink-muted">
            {error.message || 'Ứng dụng gặp sự cố tạm thời khi hiển thị trang này.'}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Thử lại
          </Button>
          <Link href="/">
            <Button variant="secondary">
              <Home className="h-4 w-4" aria-hidden="true" />
              Trang chủ
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
