import { useId, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label?: ReactNode;
  description?: ReactNode;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onCheckedChange?: (checked: boolean) => void;
}

export function Switch({
  id,
  label,
  description,
  className,
  disabled,
  onChange,
  onCheckedChange,
  'aria-describedby': describedBy,
  ...props
}: SwitchProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-description` : undefined;
  const ariaDescribedBy = [describedBy, descriptionId].filter(Boolean).join(' ') || undefined;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
    onCheckedChange?.(event.currentTarget.checked);
  };

  return (
    <div data-slot="switch-field" className={cn('f4t-switch-field', disabled && 'f4t-switch-field--disabled')}>
      <label className="f4t-switch" htmlFor={inputId}>
        <input
          {...props}
          id={inputId}
          type="checkbox"
          role="switch"
          data-slot="switch"
          disabled={disabled}
          aria-describedby={ariaDescribedBy}
          className={cn('f4t-switch__input', className)}
          onChange={handleChange}
        />
        <span className="f4t-switch__track" aria-hidden="true">
          <span className="f4t-switch__thumb" />
        </span>
        {label != null ? <span className="f4t-switch__label">{label}</span> : null}
      </label>
      {description != null ? <p className="f4t-switch__description" id={descriptionId}>{description}</p> : null}
    </div>
  );
}
