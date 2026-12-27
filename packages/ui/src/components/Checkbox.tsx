import type { InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export function Checkbox({ className, invalid = false, ...props }: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-slot="checkbox"
      data-invalid={invalid || undefined}
      className={cn('f4t-checkbox', className)}
    />
  );
}
