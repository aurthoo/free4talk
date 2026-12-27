import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface TooltipProps {
  /** Content announced as a description of the trigger. Keep it concise. */
  content: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

/**
 * A non-interactive description shown on pointer hover or keyboard focus.
 * Do not put links, buttons, or other interactive content inside a tooltip.
 */
export function Tooltip({ content, children, className, contentClassName }: TooltipProps) {
  const tooltipId = useId();

  return (
    <span className={cn('f4t-tooltip', className)}>
      <span className="f4t-tooltip__trigger" aria-describedby={tooltipId}>
        {children}
      </span>
      <span id={tooltipId} role="tooltip" className={cn('f4t-tooltip__content', contentClassName)}>
        {content}
      </span>
    </span>
  );
}
