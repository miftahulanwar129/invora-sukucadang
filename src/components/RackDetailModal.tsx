import React, { useEffect } from 'react';
import { Layers, MapPin, Printer, X } from 'lucide-react';
import { useInvora } from '../lib/store';
import type { Rack } from '../types/invora';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { QrImage } from './QrImage';

interface RackDetailModalProps {
  rack: Rack | null;
  onClose: () => void;
  onSelectMaterial: (materialId: string) => void;
}

export const RackDetailModal: React.FC<RackDetailModalProps> = ({ rack, onClose, onSelectMaterial }) => {
  const { getRackContents } = useInvora();

  useEffect(() => {
    if (!rack) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, rack]);

  if (!rack) return null;

  const contents = getRackContents(rack.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#072E1E]/45 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rack-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="clay-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-[#0B5E3B] px-3 py-1 font-mono text-xs font-extrabold text-white">
              BIN: {rack.code}
            </span>
            <h3 id="rack-detail-title" className="mt-1.5 text-lg font-extrabold text-[#0B5E3B]">
              {rack.rack_name} ({rack.level})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail rak"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <ClayCard variant="mint" padding="sm" className="mt-4 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">QR Rak Resmi</p>
            <p className="font-mono text-xs font-bold text-[#0B5E3B]">{rack.qr_code}</p>
            <p className="text-xs text-[#0B5E3B]/85">
              Scan QR ini untuk langsung melihat isi sparepart di rak {rack.code}.
            </p>
          </div>
          <QrImage value={rack.qr_code} size={96} />
        </ClayCard>

        <div className="mt-4 space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
            <Layers className="h-4 w-4" />
            Isi Rak ({contents.length} Jenis Barang)
          </h4>
          {contents.length === 0 ? (
            <ClayCard padding="sm">
              <p className="text-xs font-semibold text-[#4C6B5D]">Rak ini sedang kosong.</p>
            </ClayCard>
          ) : (
            <div className="space-y-2">
              {contents.map(({ material, stock }) => (
                <button
                  key={stock.id}
                  type="button"
                  onClick={() => onSelectMaterial(material.id)}
                  className="clay-card flex w-full items-center justify-between p-3 text-left transition-transform active:scale-99"
                >
                  <div className="min-w-0 pr-3">
                    <p className="font-mono text-xs font-extrabold text-[#2E7D32]">{material.code}</p>
                    <p className="truncate text-sm font-bold text-[#0B5E3B]">{material.name}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-extrabold text-[#0B5E3B]">{stock.qty}</p>
                    <p className="text-[10px] font-bold text-[#4C6B5D]">{material.unit}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2.5">
          <ClayButton variant="white" fullWidth onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Cetak QR Rak
          </ClayButton>
          <ClayButton variant="primary" fullWidth onClick={onClose}>
            <MapPin className="h-4 w-4" />
            Selesai
          </ClayButton>
        </div>
      </div>
    </div>
  );
};
