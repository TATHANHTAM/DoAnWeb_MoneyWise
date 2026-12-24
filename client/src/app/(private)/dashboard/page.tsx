import { cookies } from 'next/headers';
import { DashboardClient } from '@/components/DashboardClient';
import { ErrorState } from '@/components/ui/StateViews';
import { resolveMonthParam } from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { Summary, Transaction } from '@/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const sp = await searchParams;
  const cookieStore = await cookies();
  const savedMonth = cookieStore.get('mw_default_month')?.value ?? '';
  const defaultMonth = resolveMonthParam(undefined, savedMonth);
  const month = resolveMonthParam(sp.month, savedMonth);

  const [summaryRes, txRes] = await Promise.all([
    serverApiFetch<Summary>(`/summary?month=${encodeURIComponent(month)}`),
    serverApiFetch<Transaction[]>(`/transactions?month=${encodeURIComponent(month)}`),
  ]);

  if (!summaryRes.ok || !summaryRes.data) {
    return (
      <ErrorState
        message={summaryRes.errorMessage ?? 'Không thể tải dữ liệu tổng quan từ máy chủ'}
      />
    );
  }

  return (
    <DashboardClient
      initialMonth={month}
      defaultMonth={defaultMonth}
      initialSummary={summaryRes.data}
      initialTransactions={txRes.ok ? (txRes.data ?? []) : []}
    />
  );
}
