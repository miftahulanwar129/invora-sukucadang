import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useInvora, type GooeyToastItem } from '../../lib/store';

const TONE_MAP: Record<
  GooeyToastItem['type'],
  { bg: string; blob: string; icon: React.ReactNode }
> = {
  success: {
    bg: 'linear-gradient(145deg, #0d7047 0%, #0b5e3b 65%, #07462b 100%)',
    blob: '#0B5E3B',
    icon: <CheckCircle2 className="h-4 w-4 text-[#A7D7C5]" strokeWidth={2.6} />,
  },
  error: {
    bg: 'linear-gradient(145deg, #d32f2f 0%, #b71c1c 100%)',
    blob: '#B71C1C',
    icon: <XCircle className="h-4 w-4 text-[#FFCDD2]" strokeWidth={2.6} />,
  },
  warning: {
    bg: 'linear-gradient(145deg, #e08e35 0%, #c77019 100%)',
    blob: '#C77019',
    icon: <AlertTriangle className="h-4 w-4 text-[#FFF3D6]" strokeWidth={2.6} />,
  },
  info: {
    bg: 'linear-gradient(145deg, #1976d2 0%, #0d47a1 100%)',
    blob: '#1565C0',
    icon: <Info className="h-4 w-4 text-[#BBDEFB]" strokeWidth={2.6} />,
  },
};

export const GooeyNotification: React.FC = () => {
  const { toasts, dismissToast } = useInvora();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="no-print pointer-events-none fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 px-4"
    >
      {/* Hidden SVG filter for authentic liquid Gooey Drop morphing */}
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="invora-gooey-drop">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {toasts.map((toast) => {
        const tone = TONE_MAP[toast.type];
        return (
          <div
            key={toast.id}
            role="status"
            data-gooey-toast={toast.type}
            className="gooey-drop-toast pointer-events-auto relative w-full max-w-sm"
          >
            {/* Liquid Gooey Drop morphing layer behind crisp foreground */}
            <div className="gooey-liquid-layer pointer-events-none absolute inset-0" aria-hidden="true">
              <span
                className="gooey-droplet-stem absolute left-1/2 -top-2.5 h-4 w-7 -translate-x-1/2 rounded-full"
                style={{ backgroundColor: tone.blob }}
              />
              <div
                className="h-full w-full rounded-[26px]"
                style={{ backgroundColor: tone.blob }}
              />
            </div>

            {/* Crisp foreground content */}
            <div
              className="relative flex items-center gap-3 rounded-[26px] border border-white/30 px-4 py-3.5 text-white shadow-[0_22px_48px_-10px_rgba(7,46,30,0.65)] ring-4 ring-black/10"
              style={{ background: tone.bg }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 shadow-inner">
                {tone.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold leading-tight text-white">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 line-clamp-3 text-xs font-medium leading-snug text-white/95">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white/90 transition-transform hover:bg-white/25 active:scale-90"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
