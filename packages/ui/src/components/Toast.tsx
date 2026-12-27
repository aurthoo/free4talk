import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn';

export type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';
export type ToastPosition = 'top-right' | 'top-center' | 'bottom-right' | 'bottom-center';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Duration in milliseconds. Set to 0 to keep the toast until manually dismissed. */
  duration?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
}

export interface ToastContextValue {
  toast: (input: ToastInput) => string;
  dismiss: (id?: string) => void;
}

export interface ToastProviderProps {
  children: ReactNode;
  position?: ToastPosition;
  maxToasts?: number;
  className?: string;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const DEFAULT_DURATION = 5000;
const MAX_TOASTS = 5;

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const descriptionId = useId();
  const variant = item.variant ?? 'default';
  const duration = item.duration ?? DEFAULT_DURATION;

  useEffect(() => {
    if (duration <= 0 || paused) return undefined;
    const timeout = setTimeout(() => onDismiss(item.id), duration);
    return () => clearTimeout(timeout);
  }, [duration, item.id, onDismiss, paused]);

  return (
    <li
      className={cn('f4t-toast', `f4t-toast--${variant}`)}
      data-toast-id={item.id}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-describedby={item.description ? descriptionId : undefined}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="f4t-toast__body">
        <p className="f4t-toast__title">{item.title}</p>
        {item.description ? <p className="f4t-toast__description" id={descriptionId}>{item.description}</p> : null}
      </div>
      <button
        type="button"
        className="f4t-toast__close"
        aria-label={`Dismiss notification: ${item.title}`}
        onClick={() => onDismiss(item.id)}
      >
        <span aria-hidden="true">×</span>
      </button>
    </li>
  );
}

export function ToastProvider({
  children,
  position = 'bottom-right',
  maxToasts = MAX_TOASTS,
  className,
}: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id?: string) => {
    if (id === undefined) {
      setItems([]);
      return;
    }
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const id = `f4t-toast-${++nextId.current}`;
    const item: ToastItem = { ...input, id };
    setItems((current) => [...current, item].slice(-Math.max(1, maxToasts)));
    return id;
  }, [maxToasts]);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className={cn('f4t-toast-viewport', `f4t-toast-viewport--${position}`, className)}
        aria-label="Notifications"
      >
        <ol className="f4t-toast-viewport__list">
          {items.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
}
