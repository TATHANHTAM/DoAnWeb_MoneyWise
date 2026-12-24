import { cookies } from 'next/headers';
import { SettingsClient } from '@/components/SettingsClient';
import {
  resolveMonthParam,
  resolveSettingsTab,
  sanitizeReturnTo,
} from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { Budget, Category, Wallet } from '@/types';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string | string[];
    month?: string | string[];
    returnTo?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const cookieStore = await cookies();
  const savedMonth = cookieStore.get('mw_default_month')?.value ?? '';
  const defaultMonth = resolveMonthParam(undefined, savedMonth);
  const contextMonth = resolveMonthParam(sp.month, savedMonth);
  const initialTab = resolveSettingsTab(sp.tab);
  const returnTo = sanitizeReturnTo(sp.returnTo, '');

  const [walletRes, catRes, budgetRes] = await Promise.all([
    serverApiFetch<Wallet[]>('/wallets'),
    serverApiFetch<Category[]>('/categories'),
    serverApiFetch<Budget[]>('/budgets'),
  ]);

  return (
    <SettingsClient
      initialTab={initialTab}
      defaultMonth={defaultMonth}
      contextMonth={contextMonth}
      returnTo={returnTo || undefined}
      initialWallets={walletRes.ok ? (walletRes.data ?? undefined) : undefined}
      initialCategories={catRes.ok ? (catRes.data ?? undefined) : undefined}
      initialBudgets={budgetRes.ok ? (budgetRes.data ?? undefined) : undefined}
    />
  );
}
