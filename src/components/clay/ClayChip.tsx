import React from 'react';
import type { StockHealthStatus } from '../../types/invora';

interface ClayChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export const ClayChip: React.FC<ClayChipProps> = ({ active = false, className = '', children, ...rest }) => {
  return (
    <button
      type="button"
      className={`clay-chip ${active ? 'clay-chip-active' : 'clay-chip-mint'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export const StatusBadge: React.FC<{ status: StockHealthStatus; qty?: number; unit?: string }> = ({
  status,
  qty,
  unit,
}) => {
  if (status === 'habis') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F7B7B7] bg-[#FDECEC] px-3 py-1 text-xs font-bold text-[#8B1A1A]">
        <span className="h-2 w-2 rounded-full bg-[#C62828]" />
        Stok Habis{qty !== undefined ? ` (${qty}${unit ? ` ${unit}` : ''})` : ''}
      </span>
    );
  }
  if (status === 'menipis') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D08A] bg-[#FFF5D9] px-3 py-1 text-xs font-bold text-[#7A4B00]">
        <span className="h-2 w-2 rounded-full bg-[#D9822B]" />
        Menipis{qty !== undefined ? ` (${qty}${unit ? ` ${unit}` : ''})` : ''}
      </span>
    );
  }
  if (status === 'overstock') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#90CAF9] bg-[#E3F2FD] px-3 py-1 text-xs font-bold text-[#0D47A1]">
        <span className="h-2 w-2 rounded-full bg-[#1565C0]" />
        Overstock{qty !== undefined ? ` (${qty}${unit ? ` ${unit}` : ''})` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7D7C5] bg-[#E8F6F0] px-3 py-1 text-xs font-bold text-[#0B5E3B]">
      <span className="h-2 w-2 rounded-full bg-[#2E7D32]" />
      Aman{qty !== undefined ? ` (${qty}${unit ? ` ${unit}` : ''})` : ''}
    </span>
  );
};
