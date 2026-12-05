import React from 'react';

interface ClayButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'dark' | 'mint' | 'white' | 'danger' | 'warn';
  fullWidth?: boolean;
  size?: 'md' | 'lg';
}

const VARIANT_CLASS: Record<NonNullable<ClayButtonProps['variant']>, string> = {
  primary: 'clay-btn-primary',
  dark: 'clay-btn-dark',
  mint: 'clay-btn-mint',
  white: 'clay-btn-white',
  danger: 'clay-btn-danger',
  warn: 'bg-amber-500 text-white border border-amber-200 shadow-md',
};

export const ClayButton: React.FC<ClayButtonProps> = ({
  variant = 'primary',
  fullWidth = false,
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const sizeClass = size === 'lg' ? 'clay-btn-lg' : 'px-3.5 text-xs sm:px-4 sm:text-sm';
  return (
    <button
      type={type}
      className={`clay-btn ${VARIANT_CLASS[variant]} ${sizeClass} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
