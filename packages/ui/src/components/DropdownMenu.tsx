import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '../lib/cn';

export interface DropdownMenuItem {
  /** Visible action label. */
  label: string;
  /** Called after the item is activated. */
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

export interface DropdownMenuProps {
  /** Accessible name for the trigger button. */
  label: string;
  items: DropdownMenuItem[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  menuClassName?: string;
  align?: 'start' | 'end';
}

/**
 * Compact action menu with menu-button semantics, roving focus, typeahead,
 * outside-click dismissal, Escape handling, and focus restoration.
 */
export function DropdownMenu({
  label,
  items,
  open: controlledOpen,
  onOpenChange,
  className,
  menuClassName,
  align = 'end',
}: DropdownMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typeaheadRef = useRef('');
  const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const menuId = useId();

  const setOpen = (nextOpen: boolean) => {
    if (!isControlled) setUncontrolledOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const focusableItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"]:not([disabled])',
    ) ?? []);

  useEffect(() => {
    if (!open) {
      typeaheadRef.current = '';
      if (typeaheadTimerRef.current !== undefined) clearTimeout(typeaheadTimerRef.current);
      return;
    }
    const first = focusableItems()[0];
    first?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const closeAndRestoreFocus = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = focusableItems();
    if (enabled.length === 0) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAndRestoreFocus();
      }
      return;
    }

    const currentIndex = enabled.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;

    switch (event.key) {
      case 'ArrowDown':
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % enabled.length;
        break;
      case 'ArrowUp':
        nextIndex = currentIndex < 0 ? enabled.length - 1 : (currentIndex - 1 + enabled.length) % enabled.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = enabled.length - 1;
        break;
      case 'Escape':
        event.preventDefault();
        closeAndRestoreFocus();
        return;
      case 'Tab':
        setOpen(false);
        return;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          typeaheadRef.current += event.key.toLocaleLowerCase();
          if (typeaheadTimerRef.current !== undefined) clearTimeout(typeaheadTimerRef.current);
          typeaheadTimerRef.current = setTimeout(() => { typeaheadRef.current = ''; }, 500);
          const start = Math.max(currentIndex, -1) + 1;
          const ordered = [...enabled.slice(start), ...enabled.slice(0, start)];
          const match = ordered.find((item) =>
            item.textContent?.trim().toLocaleLowerCase().startsWith(typeaheadRef.current),
          );
          if (match) {
            event.preventDefault();
            match.focus();
          }
        }
        return;
    }

    event.preventDefault();
    enabled[nextIndex]?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => {
        const enabled = focusableItems();
        (event.key === 'ArrowUp' ? enabled.at(-1) : enabled[0])?.focus();
      });
    }
  };

  return (
    <div ref={rootRef} className={cn('f4t-dropdown-menu', className)}>
      <button
        ref={triggerRef}
        type="button"
        className="f4t-dropdown-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
        onKeyDown={handleTriggerKeyDown}
      >
        {label}
        <span className="f4t-dropdown-menu__chevron" aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className={cn('f4t-dropdown-menu__content', `f4t-dropdown-menu__content--${align}`, menuClassName)}
          onKeyDown={handleMenuKeyDown}
        >
          {items.map((item, index) => (
            <button
              key={`${item.label}-${index}`}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              className={cn(
                'f4t-dropdown-menu__item',
                item.destructive && 'f4t-dropdown-menu__item--destructive',
              )}
              onClick={() => {
                if (item.disabled) return;
                item.onSelect();
                closeAndRestoreFocus();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
