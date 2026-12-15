import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Layers, PackageSearch, QrCode, Tag, X } from 'lucide-react';
import { useInvora, type ScanResult } from '../lib/store';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';

interface ScannerModalProps {
  open: boolean;
  pickMode?: 'label' | 'rack' | 'any';
  title?: string;
  onClose: () => void;
  onOpenMaterial: (materialId: string) => void;
  onOpenRack: (rackId: string) => void;
  onPickResult?: (result: ScanResult) => void;
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  open,
  pickMode = 'any',
  title = 'Scanner INVORA',
  onClose,
  onOpenMaterial,
  onOpenRack,
  onPickResult,
}) => {
  const { parseScanPayload } = useInvora();
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
      } catch {
        // Abaikan error stop
      }
      try {
        inst.clear();
      } catch {
        // Abaikan
      }
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setScanResult(null);
      setCameraError(null);
    }
  }, [open]);

  const handleProcessCode = async (raw: string) => {
    const res = await parseScanPayload(raw);
    if (onPickResult && res.kind !== 'not_found') {
      if (pickMode === 'label' && res.kind === 'label') {
        onPickResult(res);
        onClose();
        return;
      }
      if (pickMode === 'rack' && res.kind === 'rack') {
        onPickResult(res);
        onClose();
        return;
      }
      if (pickMode === 'any') {
        onPickResult(res);
        onClose();
        return;
      }
    }

    if (res.kind === 'label') {
      onOpenMaterial(res.label.material_id);
      return;
    }
    if (res.kind === 'rack') {
      onOpenRack(res.rack.id);
      return;
    }
    if (res.kind === 'material') {
      onOpenMaterial(res.material.id);
      return;
    }

    setScanResult(res);
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const startCam = async () => {
      setCameraError(null);
      try {
        const html5Qr = new Html5Qrcode('invora-camera-reader');
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!cancelled) {
              cancelled = true;
              void stopCamera().then(() => {
                void handleProcessCode(decodedText);
              });
            }
          },
          () => {}
        );
        if (!cancelled) setCameraActive(true);
      } catch {
        if (!cancelled) {
          setCameraError('Kamera tidak tersedia atau izin kamera ditolak. Pastikan izin kamera aktif.');
          setCameraActive(false);
        }
      }
    };

    void startCam();

    return () => {
      cancelled = true;
      void stopCamera();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#072E1E]/55 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="clay-card max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0B5E3B] text-white">
              <QrCode aria-hidden="true" className="h-6 w-6" />
            </div>
            <div>
              <h3 id="scanner-modal-title" className="text-base font-extrabold text-[#0B5E3B]">{title}</h3>
              <p className="text-xs text-[#4C6B5D]">
                {pickMode === 'label'
                  ? 'Scan Label Material QR untuk mengisi form otomatis'
                  : pickMode === 'rack'
                    ? 'Scan QR Rak tujuan untuk mengisi rak otomatis'
                    : 'QR Rak, QR Material, atau Barcode Barang'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup scanner"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <div
            id="invora-camera-reader"
            className="min-h-[220px] overflow-hidden rounded-3xl border-2 border-[#A7D7C5] bg-[#0B5E3B]/10"
          />
          {cameraActive && <p className="text-center text-xs font-bold text-[#2E7D32]">Arahkan kamera ke QR / Barcode...</p>}
          {cameraError && (
            <ClayCard variant="warn" padding="sm">
              <p className="text-xs font-bold">{cameraError}</p>
            </ClayCard>
          )}
        </div>

        {scanResult && (
          <div className="mt-4 space-y-3">
            {scanResult.kind === 'label' && (
              <ClayCard variant="mint" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                    <Tag className="h-3.5 w-3.5" />
                    QR Material Terverifikasi
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0B5E3B]">{scanResult.label.qr_token}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/85 p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Kode Material</p>
                    <p className="font-mono font-extrabold text-[#0B5E3B]">{scanResult.label.material_code}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Nama Barang</p>
                    <p className="font-extrabold text-[#0B5E3B]">{scanResult.label.material_name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Rak / BIN</p>
                    <p className="font-bold text-[#0B5E3B]">{scanResult.label.rack_code || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">StorLoc & Plant</p>
                    <p className="font-bold text-[#0B5E3B]">
                      {scanResult.label.storloc_code} • {scanResult.label.plant_code}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Qty Label</p>
                    <p className="text-base font-extrabold text-[#2E7D32]">{scanResult.label.qty}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">User / Pemesan</p>
                    <p className="font-bold text-[#0B5E3B]">{scanResult.label.requester_name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Keterangan</p>
                    <p className="font-semibold text-[#0B5E3B]">{scanResult.label.notes || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Operator</p>
                    <p className="font-extrabold text-[#0B5E3B]">{scanResult.label.operator_name}</p>
                  </div>
                </div>
                <ClayButton
                  variant="dark"
                  fullWidth
                  onClick={() => {
                    onOpenMaterial(scanResult.label.material_id);
                  }}
                >
                  Lihat Stok Barang Ini
                </ClayButton>
              </ClayCard>
            )}

            {scanResult.kind === 'rack' && (
              <ClayCard variant="mint" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                    <Layers className="h-3.5 w-3.5" />
                    QR Rak: {scanResult.rack.code}
                  </span>
                  <span className="text-xs font-bold text-[#0B5E3B]">{scanResult.items.length} jenis barang</span>
                </div>
                <p className="text-sm font-extrabold text-[#0B5E3B]">
                  {scanResult.rack.rack_name} • {scanResult.rack.level}
                </p>
                <ClayButton
                  variant="dark"
                  fullWidth
                  onClick={() => {
                    onOpenRack(scanResult.rack.id);
                  }}
                >
                  Buka Detail & Isi Lengkap Rak
                </ClayButton>
              </ClayCard>
            )}

            {scanResult.kind === 'material' && (
              <ClayCard variant="mint" className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                  <PackageSearch className="h-3.5 w-3.5" />
                  Barang Ditemukan
                </span>
                <p className="font-mono text-xs font-extrabold text-[#2E7D32]">{scanResult.material.code}</p>
                <p className="text-base font-extrabold text-[#0B5E3B]">{scanResult.material.name}</p>
                <ClayButton
                  variant="dark"
                  fullWidth
                  onClick={() => {
                    onOpenMaterial(scanResult.material.id);
                  }}
                >
                  Buka Lokasi Rak & Stok
                </ClayButton>
              </ClayCard>
            )}

            {scanResult.kind === 'not_found' && (
              <ClayCard variant="danger" padding="sm">
                <p className="text-xs font-extrabold">Kode tidak dikenali: {scanResult.raw}</p>
                <p className="mt-1 text-xs">Pastikan QR/barcode terdaftar di master barang, rak, atau label material.</p>
              </ClayCard>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
