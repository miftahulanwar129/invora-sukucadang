import React, { useId } from 'react';

interface BaseFieldProps {
  label?: string;
  hint?: string;
  error?: string;
}

export const ClayInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & BaseFieldProps
>(({ label, hint, error, className = '', id, ...rest }, ref) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
          {label}
        </label>
      )}
      <input ref={ref} id={fieldId} className={`clay-input ${className}`} {...rest} />
      {hint && !error && <p className="text-xs text-[#4C6B5D]">{hint}</p>}
      {error && <p className="text-xs font-semibold text-[#C62828]">{error}</p>}
    </div>
  );
});
ClayInput.displayName = 'ClayInput';

export const ClaySelect: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps> = ({
  label,
  hint,
  error,
  className = '',
  id,
  children,
  ...rest
}) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
          {label}
        </label>
      )}
      <select id={fieldId} className={`clay-input appearance-none bg-white ${className}`} {...rest}>
        {children}
      </select>
      {hint && !error && <p className="text-xs text-[#4C6B5D]">{hint}</p>}
      {error && <p className="text-xs font-semibold text-[#C62828]">{error}</p>}
    </div>
  );
};

export const ClayTextarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps> = ({
  label,
  hint,
  error,
  className = '',
  id,
  rows = 3,
  ...rest
}) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
          {label}
        </label>
      )}
      <textarea id={fieldId} rows={rows} className={`clay-input py-3 ${className}`} {...rest} />
      {hint && !error && <p className="text-xs text-[#4C6B5D]">{hint}</p>}
      {error && <p className="text-xs font-semibold text-[#C62828]">{error}</p>}
    </div>
  );
};
