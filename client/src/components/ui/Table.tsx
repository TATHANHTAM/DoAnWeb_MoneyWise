import type { ReactNode } from 'react';

export function Table({
  headers,
  children,
  caption,
}: {
  headers: { label: string; align?: 'left' | 'right' | 'center' }[];
  children: ReactNode;
  caption?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-surface-border bg-surface-card shadow-card">
      <table className="min-w-full divide-y divide-surface-border text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-gradient-to-r from-blue-50/90 via-teal-50/70 to-amber-50/70 dark:from-slate-800/90 dark:via-slate-800/80 dark:to-slate-900/90">
          <tr>
            {headers.map((h) => (
              <th
                key={h.label}
                scope="col"
                className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted ${
                  h.align === 'right'
                    ? 'text-right'
                    : h.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                }`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border">{children}</tbody>
      </table>
    </div>
  );
}
