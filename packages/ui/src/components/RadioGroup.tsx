import type { InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface RadioGroupProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

export function RadioGroup({ className, invalid = false, ...props }: RadioGroupProps) {
  return (
    <input
      {...props}
      type="radio"
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-invalid={invalid || undefined}
      className={cn('f4t-radio', className)}
    />
  );
}
