'use client';

import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { apiFetch } from '@/lib/api-client';
import { useEventStream } from '@/lib/useEventStream';
import { useAppStore } from '@/store/useAppStore';
import type { User } from '@/types';
import { Button } from './ui/Button';

const baseNav = [
  { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard, accent: 'text-sky-300' },
  { href: '/transactions', label: 'Giao dịch', icon: ArrowLeftRight, accent: 'text-emerald-300' },
  { href: '/settings', label: 'Thiết lập', icon: Settings, accent: 'text-amber-300' },
];

const FOCUS_REVALIDATE_MS = 15_000;

export function PrivateShell({
  user,
  defaultMonth,
  children,
}: {
  user: User;
  defaultMonth: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const setUser = useAppStore((s) => s.setUser);
  const setDefaultMonth = useAppStore((s) => s.setDefaultMonth);
  const storeMonth = useAppStore((s) => s.month);
  const storeDefaultMonth = useAppStore((s) => s.defaultMonth);
  const sseStatus = useAppStore((s) => s.sseStatus);
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);
  const reset = useAppStore((s) => s.reset);
  const [loggingOut, setLoggingOut] = useState(false);
  const lastFocusSyncRef = useRef<number>(Date.now());

  // Sync user and cookie default month without overwriting active URL month
  useEffect(() => {
    setUser(user);
    setDefaultMonth(defaultMonth);
  }, [user, defaultMonth, setUser, setDefaultMonth]);

  // Do not hold open a financial SSE stream on the admin screen
  const sseEnabled = pathname !== '/admin' && !pathname.startsWith('/admin/');
  useEventStream(sseEnabled);

  useEffect(() => {
    if (!sseEnabled) return;
    const triggerRevalidate = () => {
      if (Date.now() - lastFocusSyncRef.current < FOCUS_REVALIDATE_MS) return;
      lastFocusSyncRef.current = Date.now();
      markEntityChanged('all');
    };
    const onOnline = () => {
      lastFocusSyncRef.current = Date.now();
      markEntityChanged('all');
    };

    window.addEventListener('focus', triggerRevalidate);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('focus', triggerRevalidate);
      window.removeEventListener('online', onOnline);
    };
  }, [sseEnabled, markEntityChanged]);

  const navItems =
    user.role === 'ADMIN'
      ? [...baseNav, { href: '/admin', label: 'Quản trị', icon: Shield, accent: 'text-orange-300' }]
      : baseNav;

  const isFinancialRoute =
    pathname === '/dashboard' ||
    pathname === '/transactions' ||
    pathname.startsWith('/transactions/');

  const resolveNavHref = (href: string) => {
    if (
      (href === '/dashboard' || href === '/transactions') &&
      isFinancialRoute &&
      storeMonth &&
      storeMonth !== storeDefaultMonth
    ) {
      return `${href}?month=${encodeURIComponent(storeMonth)}`;
    }
    return href;
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch('/auth/logout', { method: 'POST' }, false);
    } catch {
      // Redirect even if network hiccups
    } finally {
      reset();
      router.replace('/login');
      router.refresh();
    }
  };

  const sseLabel =
    sseStatus === 'connected'
      ? 'Đã kết nối'
      : sseStatus === 'reconnecting' || sseStatus === 'connecting'
        ? 'Đang kết nối lại'
        : 'Mất kết nối';

  const userInitial = (user.name?.trim()[0] || user.email[0] || 'M').toUpperCase();

  return (
    <div className="min-h-screen pb-24 lg:flex lg:pb-0">
      {/* Desktop Sidebar (1024px+) */}
      <aside className="hidden lg:flex lg:w-56 lg:shrink-0 lg:flex-col lg:border-r lg:border-white/10 lg:bg-gradient-to-b lg:from-[#0c192c] lg:via-[#0f2544] lg:to-[#0b1322] lg:text-white xl:w-64">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-blue-600 text-white shadow-md">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block text-lg font-extrabold leading-tight tracking-tight text-white">
              MoneyWise
            </span>
            <span className="block text-[11px] font-medium text-sky-200/80">
              Quản lý thu chi
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={resolveNavHref(item.href)}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                  active
                    ? 'bg-brand-gradient text-white shadow-glow'
                    : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-white' : item.accent}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 p-4">
          <div className="flex items-center gap-2">
            {sseEnabled ? (
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-xs font-medium text-slate-100">
                {sseStatus === 'connected' ? (
                  <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                )}
                <span aria-live="polite" className="truncate">
                  {sseLabel}
                </span>
              </div>
            ) : (
              <div className="flex-1 text-xs font-medium text-slate-300">Chế độ quản trị</div>
            )}
            <ThemeToggle variant="dark-surface" />
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/10 p-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-orange-400 to-teal-400 text-sm font-bold text-slate-950 shadow-sm"
            >
              {userInitial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="truncate text-xs text-slate-300/85">{user.email}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full border border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white focus-visible:ring-sky-300 focus-visible:ring-offset-slate-900"
            onClick={handleLogout}
            loading={loggingOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile & Tablet Header (< 1024px) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#0c192c] via-[#13315c] to-[#0f766e] px-4 text-white shadow-sm lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-blue-600 text-white shadow-sm">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="truncate font-bold tracking-tight text-white">MoneyWise</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {sseEnabled && (
              <span
                className="inline-flex h-2.5 w-2.5 rounded-full ring-2 ring-white/30"
                style={{
                  backgroundColor: sseStatus === 'connected' ? '#34d399' : '#fbbf24',
                }}
                title={sseLabel}
                aria-label={sseLabel}
              />
            )}
            <ThemeToggle variant="dark-surface" className="h-9 w-9" />
            <Button
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/15 hover:text-white focus-visible:ring-sky-300 focus-visible:ring-offset-slate-900"
              onClick={handleLogout}
              loading={loggingOut}
              aria-label="Đăng xuất"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-6 lg:py-6 xl:px-8 xl:py-7">
          {children}
        </main>
      </div>

      {/* Mobile & Tablet Bottom Nav (< 1024px) */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-surface-border bg-white shadow-[0_-4px_16px_rgba(15,23,42,0.08)] dark:bg-[#0f172a] lg:hidden"
      >
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={resolveNavHref(item.href)}
              className={`relative flex min-h-[58px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                active ? 'font-semibold text-brand-primary' : 'font-medium text-ink-muted'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-10 rounded-full bg-brand-gradient"
                />
              )}
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-brand-soft text-brand-primary' : ''
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
