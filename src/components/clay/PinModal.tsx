import React, { useEffect, useState } from 'react';
import { Delete, ShieldCheck, X } from 'lucide-react';
import { ClayButton } from './ClayButton';

interface PinModalProps {
  open: boolean;
  title?: string;
  description?: string;
  onClose: () => void;
  onConfirm: (pin: string) => Promise<{ ok: boolean; error?: string }>;
}

export const PinModal: React.FC<PinModalProps> = ({
  open,
  title = 'Verifikasi PIN Supervisor',
  description = 'Masukkan 4 digit PIN Supervisor untuk melanjutkan aksi sensitif ini.',
  onClose,
  onConfirm,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setError(null);
      setBusy(false);
      setShake(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose, open]);

  if (!open) return null;

  const submitPin = async (value: string) => {
    if (value.length !== 4 || busy) return;
    setBusy(true);
    setError(null);
    const res = await onConfirm(value);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'PIN Supervisor salah. Coba lagi.');
      setShake(true);
      setPin('');
      setTimeout(() => setShake(false), 380);
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#072E1E]/45 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className={`clay-card w-full max-w-sm p-5 shadow-2xl ${shake ? 'clay-shake' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]">
              <ShieldCheck aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
            </div>
            <div>
              <h3 id="pin-modal-title" className="text-base font-extrabold text-[#0B5E3B]">{title}</h3>
              <p className="text-xs text-[#4C6B5D]">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal PIN"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E8F6F0] text-[#0B5E3B]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {/* Indikator 4 Titik PIN */}
        <div className="my-5 flex justify-center gap-4">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-all ${
                  filled
                    ? 'border-[#2E7D32] bg-[#0B5E3B] text-white shadow-inner'
                    : 'border-[#A7D7C5] bg-[#F5FBF8] text-transparent'
                }`}
              >
                <span className="h-3 w-3 rounded-full bg-current" />
              </div>
            );
          })}
        </div>

        {error && (
          <div className="clay-card-danger mb-4 px-3.5 py-2.5 text-center text-xs font-bold">{error}</div>
        )}

        <p className="mb-3 text-center text-[11px] font-semibold text-[#4C6B5D]">
          Gunakan PIN Supervisor akun Anda (atur di menu Profil; demo awal: <span className="font-extrabold text-[#0B5E3B]">1234</span>)
        </p>

        {/* Keypad Empuk Target Sentuh >= 52px */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={busy}
              onClick={() => handleDigit(digit)}
              className="clay-btn clay-btn-white min-h-[54px] text-lg font-extrabold"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => setPin('')}
            className="clay-btn clay-btn-mint min-h-[54px] text-xs font-extrabold"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDigit('0')}
            className="clay-btn clay-btn-white min-h-[54px] text-lg font-extrabold"
          >
            0
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBackspace}
            aria-label="Hapus digit"
            className="clay-btn clay-btn-mint min-h-[54px]"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <ClayButton variant="white" fullWidth onClick={onClose} disabled={busy}>
            Batal
          </ClayButton>
        </div>
      </div>
    </div>
  );
};
