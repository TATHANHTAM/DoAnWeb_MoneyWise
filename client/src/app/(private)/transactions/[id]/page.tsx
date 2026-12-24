import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TransactionDetailClient } from '@/components/TransactionDetailClient';
import { sanitizeReturnTo } from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { Transaction } from '@/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Giao dịch ${id.slice(-6)}`,
  };
}

export default async function TransactionDetailPage({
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
  return <TransactionDetailClient transaction={res.data} backHref={backHref} />;
}
