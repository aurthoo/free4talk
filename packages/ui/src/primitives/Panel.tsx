import type { HTMLAttributes } from 'react';

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'article' | 'aside';
}

export function Panel({ as: Element = 'section', className = '', ...props }: PanelProps) {
  return <Element {...props} className={['f4t-panel', className].filter(Boolean).join(' ')} />;
}
