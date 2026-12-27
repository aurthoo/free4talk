import type { TextareaHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ className, invalid = false, ...props }: TextareaProps) {
  return (
    <textarea
      {...props}
      aria-invalid={invalid ? true : props['aria-invalid']}
      data-slot="textarea"
      data-invalid={invalid || undefined}
      className={cn('f4t-textarea', className)}
    />
  );
}
