import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

const naturalCollator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });

export interface SearchSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  keywords?: string;
}

interface ClaySearchSelectProps {
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  value: string;
  options: SearchSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  emptyText?: string;
  autoSort?: boolean;
}

export const ClaySearchSelect: React.FC<ClaySearchSelectProps> = ({
  label,
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Ketik untuk mencari...',
  value,
  options,
  onChange,
  disabled = false,
  emptyText = 'Tidak ada data yang cocok.',
  autoSort = true,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const fieldId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const sortedOptions = useMemo(() => {
    if (!autoSort) return options;
    return [...options].sort((a, b) => naturalCollator.compare(a.label, b.label));
  }, [autoSort, options]);

  const selected = useMemo(() => sortedOptions.find((o) => o.value === value) ?? null, [sortedOptions, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedOptions;
    const matches = sortedOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q)) ||
        (o.keywords && o.keywords.toLowerCase().includes(q))
    );
    if (!autoSort) return matches;
    const getRank = (o: SearchSelectOption): number => {
      const lbl = o.label.toLowerCase();
      if (lbl === q) return 0;
      if (lbl.startsWith(q)) return 1;
      if (lbl.includes(q)) return 2;
      return 3;
    };
    return [...matches].sort((a, b) => {
      const rankDiff = getRank(a) - getRank(b);
      if (rankDiff !== 0) return rankDiff;
      return naturalCollator.compare(a.label, b.label);
    });
  }, [autoSort, query, sortedOptions]);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative min-w-0 w-full space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`clay-input flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden text-left ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        }`}
      >
        <span className={`min-w-0 flex-1 truncate text-sm ${selected ? 'font-bold text-[#0B5E3B]' : 'font-medium text-[#4C6B5D]'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {selected?.badge && (
            <span className="rounded-full bg-[#E8F6F0] px-2 py-0.5 text-[11px] font-extrabold text-[#0B5E3B]">
              {selected.badge}
            </span>
          )}
          <ChevronDown aria-hidden="true" className={`h-4 w-4 text-[#0B5E3B] transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="clay-card absolute left-0 right-0 z-40 mt-1.5 overflow-hidden p-2.5 shadow-2xl">
          <div className="relative mb-2">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B5E3B]" />
            <input
              ref={searchRef}
              type="text"
              aria-label={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{ paddingLeft: '2.25rem', paddingRight: '2.5rem' }}
              className="clay-input min-h-[44px] py-2 text-xs"
            />
            {query && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#4C6B5D] hover:bg-[#E8F6F0]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs font-semibold text-[#4C6B5D]">{emptyText}</p>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors ${
                      isSelected ? 'bg-[#0B5E3B] text-white' : 'hover:bg-[#E8F6F0] text-[#0B5E3B]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold">{opt.label}</p>
                      {opt.sublabel && (
                        <p className={`break-words text-[11px] leading-snug ${isSelected ? 'text-[#D4EFE4]' : 'text-[#4C6B5D]'}`}>
                          {opt.sublabel}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {opt.badge && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-[#E8F6F0] text-[#0B5E3B]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check className="h-4 w-4" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
