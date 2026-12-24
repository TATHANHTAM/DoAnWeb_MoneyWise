'use client';

import { Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/StateViews';
import { Table } from '@/components/ui/Table';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import type { User } from '@/types';

export function AdminClient({ initialUsers }: { initialUsers: User[] }) {
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleStatus = async (target: User) => {
    const prevUser = target;
    const nextActive = !target.isActive;

    setBusyId(target._id);
    setError(null);
    setFeedback(null);
    setUsers((prev) => prev.map((u) => (u._id === target._id ? { ...u, isActive: nextActive } : u)));

    try {
      const updated = await apiFetch<User>(`/admin/users/${target._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setUsers((prev) => prev.map((u) => (u._id === updated._id ? updated : u)));
      setFeedback(
        updated.isActive
          ? `Đã mở khóa tài khoản ${updated.email}`
          : `Đã khóa và thu hồi phiên của ${updated.email}`
      );
    } catch (err) {
      setUsers((prev) => prev.map((u) => (u._id === prevUser._id ? prevUser : u)));
      setError(err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="animate-fade-up rounded-2xl border border-surface-border bg-surface-card p-5 shadow-card">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Quản trị người dùng</h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Chỉ hiển thị thông tin cơ bản và trạng thái tài khoản. Không hiển thị dữ liệu tài chính cá nhân.
        </p>
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {feedback}
        </p>
      )}
      {error && <ErrorState message={error} />}

      {/* Mobile & Tablet Cards (< 1024px) */}
      <div className="space-y-3 lg:hidden">
        {users.map((u) => {
          const initial = (u.name?.trim()[0] || u.email[0] || 'U').toUpperCase();
          return (
            <div
              key={u._id}
              className="space-y-3 rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm ${
                    u.role === 'ADMIN' ? 'bg-blue-700' : 'bg-orange-600'
                  }`}
                >
                  {initial}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-ink">{u.name}</p>
                  <p className="break-all text-xs text-ink-muted">{u.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={u.role === 'ADMIN' ? 'gold' : 'cyan'}>{u.role}</Badge>
                    <Badge tone={u.isActive ? 'income' : 'danger'}>
                      {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </Badge>
                  </div>
                </div>
              </div>
              <div className="flex justify-end border-t border-surface-border pt-2.5">
                {u.role === 'ADMIN' ? (
                  <span className="text-xs font-medium text-ink-muted">Tài khoản quản trị được bảo vệ</span>
                ) : (
                  <Button
                    size="sm"
                    variant={u.isActive ? 'danger' : 'secondary'}
                    loading={busyId === u._id}
                    onClick={() => void toggleStatus(u)}
                  >
                    {u.isActive ? (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Khóa tài khoản
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        Mở khóa
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (1024px+) */}
      <div className="hidden lg:block">
        <Table
          caption="Danh sách tài khoản hệ thống"
          headers={[
            { label: 'Họ tên' },
            { label: 'Email' },
            { label: 'Vai trò', align: 'center' },
            { label: 'Trạng thái', align: 'center' },
            { label: 'Thao tác', align: 'right' },
          ]}
        >
          {users.map((u) => {
            const initial = (u.name?.trim()[0] || u.email[0] || 'U').toUpperCase();
            return (
              <tr key={u._id} className="transition-colors hover:bg-surface-muted/60">
                <td className="max-w-[200px] px-4 py-3 font-medium text-ink">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${
                        u.role === 'ADMIN' ? 'bg-blue-700' : 'bg-orange-600'
                      }`}
                    >
                      {initial}
                    </span>
                    <span className="break-words">{u.name}</span>
                  </div>
                </td>
                <td className="max-w-[260px] break-all px-4 py-3 text-ink-muted">{u.email}</td>
                <td className="whitespace-nowrap px-4 py-3 text-center">
                  <Badge tone={u.role === 'ADMIN' ? 'gold' : 'cyan'}>{u.role}</Badge>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-center">
                  <Badge tone={u.isActive ? 'income' : 'danger'}>
                    {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {u.role === 'ADMIN' ? (
                    <span className="text-xs font-medium text-ink-muted">Bảo vệ</span>
                  ) : (
                    <Button
                      size="sm"
                      variant={u.isActive ? 'danger' : 'secondary'}
                      loading={busyId === u._id}
                      onClick={() => void toggleStatus(u)}
                    >
                      {u.isActive ? (
                        <>
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Khóa
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          Mở khóa
                        </>
                      )}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      </div>
    </div>
  );
}
