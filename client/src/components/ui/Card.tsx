import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-surface-border bg-surface-card/95 backdrop-blur-sm p-5 shadow-card transition-all duration-200 ${className}`}
    >
      {children}
    </div>
  );
}
