import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../lib/cn';

export type CardProps = ComponentPropsWithoutRef<'div'>;

export function Card({ className, ...props }: CardProps) {
  return <div {...props} className={cn('f4t-card', className)} />;
}

export function CardHeader({ className, ...props }: CardProps) {
  return <div {...props} className={cn('f4t-card__header', className)} />;
}

export function CardTitle({ className, ...props }: ComponentPropsWithoutRef<'h3'>) {
  return <h3 {...props} className={cn('f4t-card__title', className)} />;
}

export function CardDescription({ className, ...props }: ComponentPropsWithoutRef<'p'>) {
  return <p {...props} className={cn('f4t-card__description', className)} />;
}

export function CardContent({ className, ...props }: CardProps) {
  return <div {...props} className={cn('f4t-card__content', className)} />;
}

export function CardFooter({ className, ...props }: CardProps) {
  return <div {...props} className={cn('f4t-card__footer', className)} />;
}
