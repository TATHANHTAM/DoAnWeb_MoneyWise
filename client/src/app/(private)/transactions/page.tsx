import { cookies } from 'next/headers';
import { TransactionsClient } from '@/components/TransactionsClient';
import { resolveMonthParam, resolveTypeFilter } from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { Category, Transaction, Wallet } from '@/types';

export const dynamic = 'force-dynamic';

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[]; type?: string | string[] }>;
}) {
  const sp = await searchParams;
  const cookieStore = await cookies();
  const savedMonth = cookieStore.get('mw_default_month')?.value ?? '';
  const defaultMonth = resolveMonthParam(undefined, savedMonth);
  const initialMonth = resolveMonthParam(sp.month, savedMonth);
  const initialType = resolveTypeFilter(sp.type);

  // Always prefetch the full month list so client-side type filtering and cache stay consistent
  const [txRes, walletRes, catRes] = await Promise.all([
    serverApiFetch<Transaction[]>(`/transactions?month=${encodeURIComponent(initialMonth)}`),
    serverApiFetch<Wallet[]>('/wallets'),
    serverApiFetch<Category[]>('/categories'),
  ]);

  return (
    <TransactionsClient
      initialMonth={initialMonth}
      defaultMonth={defaultMonth}
      initialType={initialType}
      initialTransactions={txRes.ok ? (txRes.data ?? undefined) : undefined}
      initialWallets={walletRes.ok ? (walletRes.data ?? undefined) : undefined}
      initialCategories={catRes.ok ? (catRes.data ?? undefined) : undefined}
    />
  );
}
