import { cloneElement, useId, type ReactElement } from 'react';
import { cn } from '../lib/cn';

export interface TooltipProps {
  /** Content announced as a description of the trigger. Keep it concise. */
  content: string;
  /** A single focusable or otherwise interactive trigger element. */
  children: ReactElement<{ 'aria-describedby'?: string | undefined }>;
  className?: string;
  contentClassName?: string;
}

/**
 * A non-interactive description shown on pointer hover or keyboard focus.
 * The description is attached directly to the trigger for assistive technology.
 */
export function Tooltip({ content, children, className, contentClassName }: TooltipProps) {
  const tooltipId = useId();
  const existingDescription = children.props['aria-describedby'];
  const describedBy = [existingDescription, tooltipId].filter(Boolean).join(' ');

  return (
    <span className={cn('f4t-tooltip', className)}>
      {cloneElement(children, { 'aria-describedby': describedBy })}
      <span id={tooltipId} role="tooltip" className={cn('f4t-tooltip__content', contentClassName)}>
        {content}
      </span>
    </span>
  );
}
