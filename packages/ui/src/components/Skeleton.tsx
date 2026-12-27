import type { ComponentPropsWithoutRef, CSSProperties } from 'react';
import { cn } from '../lib/cn';

export type SkeletonVariant = 'text' | 'circular' | 'rectangular';

export interface SkeletonProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  variant?: SkeletonVariant;
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
}

export function Skeleton({
  variant = 'rectangular',
  width,
  height,
  className,
  style,
  ...props
}: SkeletonProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn('f4t-skeleton', `f4t-skeleton--${variant}`, className)}
      style={{ ...style, ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}) }}
    />
  );
}
