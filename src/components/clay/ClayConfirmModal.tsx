import React, { useEffect } from 'react';
import { AlertTriangle, BellRing, X } from 'lucide-react';
import { ClayButton } from './ClayButton';

interface ClayConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ClayConfirmModal: React.FC<ClayConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center bg-[#072E1E]/55 px-4 pt-12 backdrop-blur-xs sm:items-center sm:pt-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="clay-confirm-title"
      aria-describedby="clay-confirm-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="gooey-drop-toast clay-card w-full max-w-sm space-y-4 border-2 border-[#A7D7C5]/70 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-inner ${
                danger ? 'bg-[#FDECEC] text-[#C62828]' : 'bg-[#E8F6F0] text-[#0B5E3B]'
              }`}
            >
              {danger ? <AlertTriangle aria-hidden="true" className="h-5 w-5" /> : <BellRing aria-hidden="true" className="h-5 w-5" />}
            </div>
            <div>
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  danger ? 'bg-[#FDECEC] text-[#C62828]' : 'bg-[#E8F6F0] text-[#0B5E3B]'
                }`}
              >
                Notifikasi Konfirmasi
              </span>
              <h3 id="clay-confirm-title" className="mt-0.5 text-base font-extrabold text-[#0B5E3B]">
                {title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup konfirmasi"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <p id="clay-confirm-desc" className="rounded-2xl bg-[#F5FBF8] px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[#0B5E3B]">
          {message}
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <ClayButton variant="white" onClick={onCancel}>
            {cancelLabel}
          </ClayButton>
          <ClayButton variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </ClayButton>
        </div>
      </div>
    </div>
  );
};
