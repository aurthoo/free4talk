import type { InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export type InputSize = 'small' | 'medium' | 'large';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  invalid?: boolean;
  size?: InputSize;
}

export function Input({
  className,
  invalid = false,
  size = 'medium',
  type = 'text',
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      type={type}
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-slot="input"
      data-invalid={invalid || undefined}
      className={cn('f4t-input', `f4t-input--${size}`, className)}
    />
  );
}
