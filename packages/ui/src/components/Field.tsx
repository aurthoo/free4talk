import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from '../lib/cn';

export type FieldProps = ComponentPropsWithoutRef<'div'>;

export function Field({ className, ...props }: FieldProps) {
  return <div {...props} data-slot="field" className={cn('f4t-field', className)} />;
}

export interface FieldLabelProps extends ComponentPropsWithoutRef<'label'> {
  required?: boolean;
}

export function FieldLabel({ className, children, required = false, ...props }: FieldLabelProps) {
  return (
    <label {...props} data-slot="field-label" className={cn('f4t-field__label', className)}>
      {children}
      {required ? <span className="f4t-field__required" aria-hidden="true"> *</span> : null}
    </label>
  );
}

export function FieldDescription({ className, ...props }: ComponentPropsWithoutRef<'p'>) {
  return <p {...props} data-slot="field-description" className={cn('f4t-field__description', className)} />;
}

export interface FieldErrorProps extends ComponentPropsWithoutRef<'p'> {
  children?: ReactNode;
}

export function FieldError({ className, children, ...props }: FieldErrorProps) {
  if (children == null || children === false) return null;

  return (
    <p
      {...props}
      role={props.role ?? 'alert'}
      aria-live={props['aria-live'] ?? 'polite'}
      data-slot="field-error"
      className={cn('f4t-field__error', className)}
    >
      {children}
    </p>
  );
}
