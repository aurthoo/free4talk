import type { SelectHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export function Select({ className, invalid = false, children, ...props }: SelectProps) {
  return (
    <select
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-slot="select"
      data-invalid={invalid || undefined}
      className={cn('f4t-select', className)}
    >
      {children}
    </select>
  );
}
