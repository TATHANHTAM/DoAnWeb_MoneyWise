'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function SessionRefreshGate() {
  const router = useRouter();
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => {
        if (res.ok) {
          router.refresh();
        } else {
          router.replace('/login');
        }
      })
      .catch(() => {
        router.replace('/login');
      });
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-canvas px-4 text-ink-muted">
      <Loader2 className="h-7 w-7 animate-spin text-brand-primary" aria-hidden="true" />
      <p className="text-sm font-medium">Đang làm mới phiên đăng nhập...</p>
    </div>
  );
}
