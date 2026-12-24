'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ThemeToggle({
  variant = 'light',
  className = '',
}: {
  variant?: 'light' | 'dark-surface';
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggle = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('mw_theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const label = isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối';

  const toneClass =
    variant === 'dark-surface'
      ? 'border border-white/20 bg-white/10 text-amber-200 hover:bg-white/20 hover:text-amber-100 focus-visible:ring-sky-300 focus-visible:ring-offset-slate-900'
      : 'border border-surface-border bg-surface-card text-amber-600 shadow-sm hover:border-blue-400/70 hover:bg-surface-muted dark:text-amber-300 focus-visible:ring-brand-primary';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mounted ? label : 'Chuyển chế độ sáng tối'}
      title={mounted ? label : 'Chuyển chế độ sáng tối'}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 cursor-pointer ${toneClass} ${className}`}
    >
      {mounted && isDark ? (
        <Sun className="h-4 w-4 transition-transform duration-300 rotate-0 scale-100" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 transition-transform duration-300 rotate-0 scale-100" aria-hidden="true" />
      )}
    </button>
  );
}
