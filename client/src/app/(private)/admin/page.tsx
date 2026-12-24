import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { AdminClient } from '@/components/AdminClient';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/StateViews';
import { serverApiFetch } from '@/lib/server-api';
import type { User } from '@/types';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const res = await serverApiFetch<User[]>('/admin/users');

  if (res.status === 403) {
    return (
      <Card className="mx-auto max-w-lg animate-fade-up space-y-4 py-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-status-danger dark:bg-red-950/70">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-ink">403 — Không có quyền truy cập</h1>
        <p className="text-sm text-ink-muted">
          Trang quản trị người dùng chỉ dành cho tài khoản vai trò ADMIN.
        </p>
        <div>
          <Link href="/dashboard" className={buttonClasses({ variant: 'secondary' })}>
            Quay lại Tổng quan
          </Link>
        </div>
      </Card>
    );
  }

  if (!res.ok || !res.data) {
    return (
      <ErrorState message={res.errorMessage ?? 'Không thể tải danh sách người dùng'} />
    );
  }

  return <AdminClient initialUsers={res.data} />;
}
