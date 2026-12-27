import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../lib/cn';

export type ProgressSize = 'small' | 'medium' | 'large';

export interface ProgressProps extends Omit<ComponentPropsWithoutRef<'div'>, 'role'> {
  value?: number;
  max?: number;
  label?: string;
  size?: ProgressSize;
  indicatorClassName?: string;
}

export function Progress({
  value,
  max = 100,
  label = 'Progress',
  size = 'medium',
  className,
  indicatorClassName,
  'aria-label': ariaLabel,
  ...props
}: ProgressProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = value === undefined || !Number.isFinite(value)
    ? undefined
    : Math.min(safeMax, Math.max(0, value));
  const percentage = safeValue === undefined ? undefined : (safeValue / safeMax) * 100;

  return (
    <div
      {...props}
      role="progressbar"
      aria-label={ariaLabel ?? label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      className={cn('f4t-progress', `f4t-progress--${size}`, percentage === undefined && 'f4t-progress--indeterminate', className)}
    >
      <span className="f4t-progress__track">
        <span
          className={cn('f4t-progress__indicator', indicatorClassName)}
          style={percentage === undefined ? undefined : { width: `${percentage}%` }}
        />
      </span>
    </div>
  );
}
