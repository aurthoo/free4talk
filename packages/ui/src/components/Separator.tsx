import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../lib/cn';

export interface SeparatorProps extends ComponentPropsWithoutRef<'div'> {
  orientation?: 'horizontal' | 'vertical';
  decorative?: boolean;
}

export function Separator({
  orientation = 'horizontal',
  decorative = true,
  className,
  role,
  ...props
}: SeparatorProps) {
  return (
    <div
      {...props}
      role={decorative ? undefined : role ?? 'separator'}
      aria-orientation={decorative ? undefined : orientation}
      data-orientation={orientation}
      className={cn('f4t-separator', `f4t-separator--${orientation}`, className)}
    />
  );
}
