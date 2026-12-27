import type { InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export function Radio({ className, invalid = false, ...props }: RadioProps) {
  return (
    <input
      {...props}
      type="radio"
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-slot="radio"
      data-invalid={invalid || undefined}
      className={cn('f4t-radio', className)}
    />
  );
}
