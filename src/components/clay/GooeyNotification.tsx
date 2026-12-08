import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useInvora, type GooeyToastItem } from '../../lib/store';

const TONE_MAP: Record<
  GooeyToastItem['type'],
  { bg: string; accent: string; iconBg: string; icon: React.ReactNode }
> = {
  success: {
    bg: 'linear-gradient(145deg, #0d7047 0%, #0b5e3b 65%, #07462b 100%)',
    accent: '#A7D7C5',
    iconBg: 'bg-white/15 text-[#A7D7C5]',
    icon: <CheckCircle2 aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />,
  },
  error: {
    bg: 'linear-gradient(145deg, #c62828 0%, #9b1c1c 100%)',
    accent: '#FFCDD2',
    iconBg: 'bg-white/15 text-[#FFCDD2]',
    icon: <XCircle aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />,
  },
  warning: {
    bg: 'linear-gradient(145deg, #b45309 0%, #92400e 100%)',
    accent: '#FDE68A',
    iconBg: 'bg-white/15 text-[#FDE68A]',
    icon: <AlertTriangle aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />,
  },
  info: {
    bg: 'linear-gradient(145deg, #1565c0 0%, #0d47a1 100%)',
    accent: '#BBDEFB',
    iconBg: 'bg-white/15 text-[#BBDEFB]',
    icon: <Info aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />,
  },
};

export const GooeyNotification: React.FC = () => {
  const { toasts, dismissToast, pauseToast, resumeToast } = useInvora();

  const prominentToast = toasts.find((t) => t.prominent) ?? null;
  const miniToasts = toasts.filter((t) => !t.prominent);

  useEffect(() => {
    if (!prominentToast) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissToast(prominentToast.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissToast, prominentToast]);

  if (toasts.length === 0) return null;

  return (
    <>
      {/* 1. Notifikasi Ringan: Mini Toast di Pojok Kanan Atas (Desktop) / Atas (Mobile) */}
      {miniToasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          className="no-print pointer-events-none fixed inset-x-3 top-16 z-[95] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-88 sm:items-end"
        >
          {miniToasts.map((toast) => {
            const tone = TONE_MAP[toast.type];
            const duration = toast.durationMs ?? 2400;
            return (
              <div
                key={toast.id}
                role="status"
                onMouseEnter={() => pauseToast(toast.id)}
                onMouseLeave={() => resumeToast(toast.id)}
                className="pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-white/25 text-white shadow-lg"
                style={{ background: tone.bg }}
              >
                <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.iconBg}`}>
                    {tone.icon}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label={`${toast.title}. Klik untuk menutup`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-extrabold leading-tight text-white">{toast.title}</p>
                    {toast.message && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-white/95">
                        {toast.message}
                      </p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label="Tutup notifikasi"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 active:scale-95"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
                {duration > 0 && (
                  <div className="h-1 w-full bg-black/20" aria-hidden="true">
                    <div
                      className="toast-progress-bar h-full"
                      style={{
                        backgroundColor: tone.accent,
                        animationDuration: `${duration}ms`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 2. Notifikasi Penting (Simpan Database / Error): Pop-up Ringkas di Tengah dengan Tombol OK */}
      {prominentToast && (
        <div
          className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-[#072E1E]/35 px-4 backdrop-blur-[1px]"
          role={prominentToast.type === 'error' ? 'alertdialog' : 'status'}
          aria-modal="true"
          aria-labelledby="prominent-notif-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismissToast(prominentToast.id);
          }}
        >
          {(() => {
            const tone = TONE_MAP[prominentToast.type];
            const duration = prominentToast.durationMs ?? 0;
            return (
              <div
                onMouseEnter={() => pauseToast(prominentToast.id)}
                onMouseLeave={() => resumeToast(prominentToast.id)}
                className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/30 text-white shadow-2xl"
                style={{ background: tone.bg }}
              >
                <div className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.iconBg}`}>
                      {tone.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p id="prominent-notif-title" className="text-sm font-extrabold leading-tight text-white">
                        {prominentToast.title}
                      </p>
                      {prominentToast.message && (
                        <p className="mt-1 text-xs font-medium leading-relaxed text-white/95">
                          {prominentToast.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => dismissToast(prominentToast.id)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-white px-4 text-xs font-extrabold text-[#0B5E3B] shadow-sm transition-transform hover:bg-[#E8F6F0] active:scale-98"
                  >
                    OK, Mengerti
                  </button>
                </div>
                {duration > 0 && (
                  <div className="h-1 w-full bg-black/20" aria-hidden="true">
                    <div
                      className="toast-progress-bar h-full"
                      style={{
                        backgroundColor: tone.accent,
                        animationDuration: `${duration}ms`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </>
  );
};
