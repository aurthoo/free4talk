import type { HTMLAttributes } from 'react';

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'positive' | 'neutral' | 'warning';
}

export function StatusBadge({ tone = 'neutral', className = '', ...props }: StatusBadgeProps) {
  return (
    <span
      {...props}
      className={['f4t-status-badge', `f4t-status-badge--${tone}`, className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
