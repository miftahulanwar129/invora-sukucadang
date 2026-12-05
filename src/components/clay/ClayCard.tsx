import React from 'react';

interface ClayCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'white' | 'mint' | 'dark' | 'warn' | 'danger';
  padding?: 'sm' | 'md' | 'lg' | 'none';
}

const VARIANT_CLASS: Record<NonNullable<ClayCardProps['variant']>, string> = {
  white: 'clay-card',
  mint: 'clay-card-mint',
  dark: 'clay-card-dark',
  warn: 'clay-card-warn',
  danger: 'clay-card-danger',
};

const PAD_CLASS: Record<NonNullable<ClayCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export const ClayCard: React.FC<ClayCardProps> = ({
  variant = 'white',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  return (
    <div className={`${VARIANT_CLASS[variant]} ${PAD_CLASS[padding]} ${className}`} {...rest}>
      {children}
    </div>
  );
};
