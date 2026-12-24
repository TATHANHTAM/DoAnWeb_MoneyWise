import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PrivateShell } from '@/components/PrivateShell';
import { SessionRefreshGate } from '@/components/SessionRefreshGate';
import { resolveMonthParam } from '@/lib/format';
import { serverApiFetch } from '@/lib/server-api';
import type { User } from '@/types';

export const dynamic = 'force-dynamic';

export default async function PrivateLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const meResult = await serverApiFetch<{ user: User }>('/auth/me');

  if (meResult.needsRefresh) {
    return <SessionRefreshGate />;
  }

  if (meResult.status === 403) {
    redirect('/login?reason=locked');
  }

  if (!meResult.ok || !meResult.data?.user) {
    redirect('/login');
  }

  const cookieStore = await cookies();
  const savedMonth = cookieStore.get('mw_default_month')?.value ?? '';
  const defaultMonth = resolveMonthParam(undefined, savedMonth);

  return (
    <PrivateShell user={meResult.data.user} defaultMonth={defaultMonth}>
      {children}
      {modal}
    </PrivateShell>
  );
}
