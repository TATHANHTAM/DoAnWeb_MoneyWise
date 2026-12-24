'use client';

import { useActionState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAppStore } from '@/store/useAppStore';
import {
  saveDefaultMonthAction,
  type DefaultMonthActionState,
} from '@/app/(private)/settings/actions';

const initialState: DefaultMonthActionState = { ok: false };

export function DefaultMonthForm({ initialMonth }: { initialMonth: string }) {
  const [state, formAction, pending] = useActionState(saveDefaultMonthAction, initialState);
  const setDefaultMonth = useAppStore((s) => s.setDefaultMonth);

  useEffect(() => {
    if (state.ok && state.month) {
      setDefaultMonth(state.month);
    }
  }, [state, setDefaultMonth]);

  return (
    <Card className="space-y-3 border-surface-border bg-surface-card">
      <div>
        <h2 className="text-base font-bold text-ink">Tháng mặc định</h2>
        <p className="text-xs text-ink-muted">Tháng được chọn khi mở ứng dụng</p>
      </div>
      <form action={formAction} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label
            htmlFor="default-month-input"
            className="block text-xs font-semibold text-ink"
          >
            Chọn tháng
          </label>
          <input
            id="default-month-input"
            name="month"
            type="month"
            defaultValue={state.month ?? initialMonth}
            required
            className="min-h-[44px] rounded-xl border border-surface-border bg-surface-card px-3 py-2 text-sm text-ink shadow-sm focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
          />
        </div>
        <Button type="submit" loading={pending}>
          Lưu
        </Button>
      </form>
      {state.message && (
        <p
          role="status"
          className={`text-xs font-semibold ${
            state.ok ? 'text-brand-accent' : 'text-status-danger'
          }`}
        >
          {state.message}
        </p>
      )}
    </Card>
  );
}
