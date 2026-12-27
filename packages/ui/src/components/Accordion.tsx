import {
  createContext,
  useContext,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn';

export type AccordionType = 'single' | 'multiple';

interface AccordionContextValue {
  id: string;
  type: AccordionType;
  openValues: string[];
  toggle: (value: string) => void;
}
interface AccordionItemContextValue {
  value: string;
  disabled: boolean;
  open: boolean;
}
const AccordionContext = createContext<AccordionContextValue | null>(null);
const AccordionItemContext = createContext<AccordionItemContextValue | null>(null);

function useAccordionContext(name: string) {
  const context = useContext(AccordionContext);
  if (!context) throw new Error(`${name} must be used within Accordion`);
  return context;
}
function useAccordionItemContext(name: string) {
  const context = useContext(AccordionItemContext);
  if (!context) throw new Error(`${name} must be used within AccordionItem`);
  return context;
}

export interface AccordionProps extends HTMLAttributes<HTMLDivElement> {
  type?: AccordionType;
  value?: string | string[];
  defaultValue?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  collapsible?: boolean;
  children?: ReactNode;
}

export function Accordion({
  type = 'single',
  value: controlledValue,
  defaultValue,
  onValueChange,
  collapsible = true,
  id,
  className,
  children,
  ...props
}: AccordionProps) {
  const generatedId = useId();
  const normalize = (input: string | string[] | undefined) => {
    if (Array.isArray(input)) return type === 'multiple' ? input : input.slice(0, 1);
    return input ? [input] : [];
  };
  const [internalValue, setInternalValue] = useState<string[]>(normalize(defaultValue));
  const isControlled = controlledValue !== undefined;
  const openValues = isControlled ? normalize(controlledValue) : internalValue;

  const toggle = (next: string) => {
    const isOpen = openValues.includes(next);
    let updated: string[];
    if (type === 'multiple') {
      updated = isOpen ? openValues.filter((item) => item !== next) : [...openValues, next];
    } else {
      updated = isOpen ? (collapsible ? [] : openValues) : [next];
    }
    if (!isControlled) setInternalValue(updated);
    onValueChange?.(type === 'multiple' ? updated : (updated[0] ?? ''));
  };

  return (
    <AccordionContext.Provider value={{ id: id ?? generatedId, type, openValues, toggle }}>
      <div {...props} id={id} className={cn('f4t-accordion', className)}>{children}</div>
    </AccordionContext.Provider>
  );
}

export interface AccordionItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  disabled?: boolean;
  children?: ReactNode;
}
export function AccordionItem({ value, disabled = false, className, children, ...props }: AccordionItemProps) {
  const { openValues } = useAccordionContext('AccordionItem');
  return (
    <AccordionItemContext.Provider value={{ value, disabled, open: openValues.includes(value) }}>
      <div {...props} data-state={openValues.includes(value) ? 'open' : 'closed'}
        data-disabled={disabled ? '' : undefined}
        className={cn('f4t-accordion__item', className)}>
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
}

export type AccordionTriggerProps = ButtonHTMLAttributes<HTMLButtonElement>;
export function AccordionTrigger({ className, onClick, disabled, ...props }: AccordionTriggerProps) {
  const root = useAccordionContext('AccordionTrigger');
  const item = useAccordionItemContext('AccordionTrigger');
  const triggerId = `${root.id}-trigger-${encodeURIComponent(item.value)}`;
  const panelId = `${root.id}-panel-${encodeURIComponent(item.value)}`;
  return (
    <h3 className="f4t-accordion__heading">
      <button {...props} id={triggerId} type="button" aria-expanded={item.open}
        aria-controls={panelId} disabled={disabled || item.disabled}
        className={cn('f4t-accordion__trigger', className)}
        onClick={(event) => { onClick?.(event); if (!event.defaultPrevented && !item.disabled && !disabled) root.toggle(item.value); }} />
    </h3>
  );
}

export type AccordionContentProps = HTMLAttributes<HTMLDivElement>;
export function AccordionContent({ className, ...props }: AccordionContentProps) {
  const root = useAccordionContext('AccordionContent');
  const item = useAccordionItemContext('AccordionContent');
  return (
    <div {...props} id={`${root.id}-panel-${encodeURIComponent(item.value)}`}
      role="region" aria-labelledby={`${root.id}-trigger-${encodeURIComponent(item.value)}`}
      hidden={!item.open} className={cn('f4t-accordion__content', className)} />
  );
}
