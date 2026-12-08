import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface ClayPasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  hint?: string;
  error?: string;
}

export const ClayPasswordInput: React.FC<ClayPasswordInputProps> = ({
  label,
  hint,
  error,
  className = '',
  id,
  ...rest
}) => {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          style={{ paddingRight: '3.2rem' }}
          className={`clay-input ${className}`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#0B5E3B] hover:bg-[#E8F6F0] active:scale-95"
        >
          {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      {hint && !error && <p className="text-xs text-[#4C6B5D]">{hint}</p>}
      {error && <p className="text-xs font-semibold text-[#C62828]">{error}</p>}
    </div>
  );
};
