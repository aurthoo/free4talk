import {
  createContext,
  useContext,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import { cn } from '../lib/cn';

type TabsOrientation = 'horizontal' | 'vertical';

interface TabsContextValue {
  id: string;
  value: string;
  orientation: TabsOrientation;
  setValue: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(componentName: string) {
  const context = useContext(TabsContext);
  if (!context) throw new Error(`${componentName} must be used within Tabs`);
  return context;
}

export interface TabsProps extends HTMLAttributes<HTMLDivElement> {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  orientation?: TabsOrientation;
  children?: ReactNode;
}

export function Tabs({
  defaultValue,
  value: controlledValue,
  onValueChange,
  orientation = 'horizontal',
  id,
  className,
  children,
  ...props
}: TabsProps) {
  const generatedId = useId();
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? controlledValue ?? '');
  const value = controlledValue !== undefined ? controlledValue : uncontrolledValue;
  const setValue = (nextValue: string) => {
    if (controlledValue === undefined) setUncontrolledValue(nextValue);
    onValueChange?.(nextValue);
  };

  return (
    <TabsContext.Provider value={{ id: id ?? generatedId, value, orientation, setValue }}>
      <div {...props} id={id} className={cn('f4t-tabs', `f4t-tabs--${orientation}`, className)}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export type TabsListProps = HTMLAttributes<HTMLDivElement>;

export function TabsList({ className, ...props }: TabsListProps) {
  const { orientation } = useTabsContext('TabsList');
  return (
    <div
      {...props}
      role="tablist"
      aria-orientation={orientation}
      className={cn('f4t-tabs__list', className)}
    />
  );
}

export interface TabsTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

export function TabsTrigger({ value, disabled, className, onKeyDown, onClick, ...props }: TabsTriggerProps) {
  const context = useTabsContext('TabsTrigger');
  const selected = context.value === value;
  const tabId = `${context.id}-tab-${encodeURIComponent(value)}`;
  const panelId = `${context.id}-panel-${encodeURIComponent(value)}`;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    const previousKey = context.orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
    const nextKey = context.orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
    if (![previousKey, nextKey, 'Home', 'End'].includes(event.key)) return;

    const list = event.currentTarget.closest('[role="tablist"]');
    const tabs = Array.from(
      list?.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)') ?? [],
    );
    if (tabs.length === 0) return;

    event.preventDefault();
    const currentIndex = tabs.indexOf(event.currentTarget);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : event.key === nextKey
          ? (currentIndex + 1) % tabs.length
          : (currentIndex - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    nextTab?.focus();
    const nextValue = nextTab?.getAttribute('data-tabs-value');
    if (nextValue) context.setValue(nextValue);
  };

  return (
    <button
      {...props}
      type="button"
      role="tab"
      id={tabId}
      data-tabs-value={value}
      aria-selected={selected}
      aria-controls={panelId}
      tabIndex={selected ? 0 : -1}
      disabled={disabled}
      className={cn('f4t-tabs__trigger', selected && 'f4t-tabs__trigger--active', className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !disabled) context.setValue(value);
      }}
      onKeyDown={handleKeyDown}
    />
  );
}

export interface TabsContentProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({ value, className, ...props }: TabsContentProps) {
  const { id, value: selectedValue } = useTabsContext('TabsContent');
  const selected = selectedValue === value;
  return (
    <div
      {...props}
      role="tabpanel"
      id={`${id}-panel-${encodeURIComponent(value)}`}
      aria-labelledby={`${id}-tab-${encodeURIComponent(value)}`}
      tabIndex={0}
      hidden={!selected}
      className={cn('f4t-tabs__content', className)}
    />
  );
}
