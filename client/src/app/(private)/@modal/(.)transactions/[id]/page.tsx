import { notFound } from 'next/navigation';
import { TransactionQuickViewModal } from '@/components/TransactionQuickViewModal';
import { sanitizeReturnTo } from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { Transaction } from '@/types';

export const dynamic = 'force-dynamic';

export default async function InterceptedTransactionModalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const res = await serverApiFetch<Transaction>(`/transactions/${encodeURIComponent(id)}`);

  if (!res.ok || !res.data) {
    notFound();
  }

  const backHref = sanitizeReturnTo(sp.from, '/transactions');
  return <TransactionQuickViewModal transaction={res.data} backHref={backHref} />;
}
