import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'positive' | 'neutral' | 'warning' | 'destructive';
}

export function StatusBadge({ tone = 'neutral', className, ...props }: StatusBadgeProps) {
  return (
    <span
      {...props}
      className={cn('f4t-status-badge', `f4t-status-badge--${tone}`, className)}
    />
  );
}
