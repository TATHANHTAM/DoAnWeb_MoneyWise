'use client';

import { AlertCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';

export interface ErrorSummaryItem {
  fieldId?: string;
  message: string;
}

export function ErrorSummary({
  title = 'Vui lòng kiểm tra lại thông tin',
  errors,
  formError,
}: {
  title?: string;
  errors: ErrorSummaryItem[];
  formError?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const allItems = formError ? [{ message: formError }, ...errors] : errors;

  useEffect(() => {
    if (allItems.length > 0 && ref.current) {
      ref.current.focus();
    }
  }, [allItems.length, formError]);

  if (allItems.length === 0) return null;

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 focus:outline-none focus:ring-2 focus:ring-status-danger dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-danger" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">{title}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs">
            {allItems.map((item, idx) => (
              <li key={`${item.fieldId ?? 'form'}-${idx}`}>
                {item.fieldId ? (
                  <a
                    href={`#${item.fieldId}`}
                    className="underline hover:text-red-700 dark:hover:text-red-100"
                  >
                    {item.message}
                  </a>
                ) : (
                  item.message
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
