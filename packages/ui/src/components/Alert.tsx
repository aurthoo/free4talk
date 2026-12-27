import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../lib/cn';

export type AlertVariant = 'default' | 'info' | 'success' | 'warning' | 'destructive';

export interface AlertProps extends ComponentPropsWithoutRef<'div'> {
  variant?: AlertVariant;
}

export function Alert({ variant = 'default', className, role, ...props }: AlertProps) {
  return (
    <div
      {...props}
      role={role ?? (variant === 'destructive' ? 'alert' : 'status')}
      className={cn('f4t-alert', `f4t-alert--${variant}`, className)}
    />
  );
}

export type AlertTitleProps = ComponentPropsWithoutRef<'h5'>;

export function AlertTitle({ className, ...props }: AlertTitleProps) {
  return <h5 {...props} className={cn('f4t-alert__title', className)} />;
}

export type AlertDescriptionProps = ComponentPropsWithoutRef<'div'>;

export function AlertDescription({ className, ...props }: AlertDescriptionProps) {
  return <div {...props} className={cn('f4t-alert__description', className)} />;
}
