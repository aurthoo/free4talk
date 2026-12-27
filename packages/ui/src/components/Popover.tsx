import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '../lib/cn';

export type PopoverAlign = 'start' | 'center' | 'end';
interface PopoverContextValue {
  id: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
}
const PopoverContext = createContext<PopoverContextValue | null>(null);
function usePopoverContext(name: string) {
  const context = useContext(PopoverContext);
  if (!context) throw new Error(`${name} must be used within Popover`);
  return context;
}

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
  className?: string;
}
export function Popover({ open: controlledOpen, defaultOpen = false, onOpenChange, children, className }: PopoverProps) {
  const generatedId = useId();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  return (
    <PopoverContext.Provider value={{ id: generatedId, open, setOpen, triggerRef, contentRef }}>
      <div className={cn('f4t-popover', className)}>{children}</div>
    </PopoverContext.Provider>
  );
}

export type PopoverTriggerProps = ButtonHTMLAttributes<HTMLButtonElement>;
export function PopoverTrigger({ className, onClick, ...props }: PopoverTriggerProps) {
  const context = usePopoverContext('PopoverTrigger');
  return (
    <button {...props} ref={context.triggerRef} type="button" aria-haspopup="dialog"
      aria-expanded={context.open} aria-controls={`${context.id}-content`}
      className={cn('f4t-popover__trigger', className)}
      onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) context.setOpen(!context.open); }} />
  );
}

export interface PopoverContentProps extends HTMLAttributes<HTMLDivElement> {
  align?: PopoverAlign;
  onEscapeKeyDown?: (event: WindowEventMap['keydown']) => void;
}
export function PopoverContent({ align = 'center', className, onKeyDown, onEscapeKeyDown, ...props }: PopoverContentProps) {
  const context = usePopoverContext('PopoverContent');

  useEffect(() => {
    if (!context.open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (context.contentRef.current?.contains(target) || context.triggerRef.current?.contains(target)) return;
      context.setOpen(false);
    };
    const onDocumentKeyDown = (event: WindowEventMap['keydown']) => {
      if (event.key !== 'Escape') return;
      onEscapeKeyDown?.(event);
      if (!event.defaultPrevented) {
        context.setOpen(false);
        context.triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onDocumentKeyDown);
    };
  }, [context.open, context.setOpen, context.triggerRef, context.contentRef, onEscapeKeyDown]);

  if (!context.open) return null;
  return (
    <div {...props} ref={context.contentRef} id={`${context.id}-content`}
      role="dialog" aria-modal="false" data-align={align}
      className={cn('f4t-popover__content', `f4t-popover__content--${align}`, className)}
      onKeyDown={onKeyDown} />
  );
}
