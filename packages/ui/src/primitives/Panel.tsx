import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'article' | 'aside';
}

export function Panel({ as: Element = 'section', className, ...props }: PanelProps) {
  return <Element {...props} className={cn('f4t-panel', className)} />;
}
