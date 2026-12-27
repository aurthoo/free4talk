import type { FieldsetHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface RadioGroupProps extends FieldsetHTMLAttributes<HTMLFieldSetElement> {
  invalid?: boolean;
}

export function RadioGroup({ className, invalid = false, ...props }: RadioGroupProps) {
  return (
    <fieldset
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-invalid={invalid || undefined}
      className={cn('f4t-radio-group', className)}
    />
  );
}
