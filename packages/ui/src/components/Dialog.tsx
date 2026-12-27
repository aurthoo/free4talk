import { useEffect, useId, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface DialogProps extends Omit<
  ComponentPropsWithoutRef<'dialog'>,
  'open' | 'onClose' | 'onCancel' | 'children' | 'aria-labelledby' | 'aria-describedby'
> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
}

/**
 * Controlled modal dialog backed by the browser's native dialog element.
 * Native modal behavior supplies focus containment, Escape handling, and
 * focus restoration without a third-party runtime dependency.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  ...props
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      {...props}
      ref={dialogRef}
      className={cn('f4t-dialog', className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClose={() => {
        if (open) onOpenChange(false);
      }}
    >
      <div className="f4t-dialog__surface">
        <header className="f4t-dialog__header">
          <h2 className="f4t-dialog__title" id={titleId}>{title}</h2>
          {description ? (
            <p className="f4t-dialog__description" id={descriptionId}>{description}</p>
          ) : null}
        </header>
        <div className="f4t-dialog__content">{children}</div>
      </div>
    </dialog>
  );
}
