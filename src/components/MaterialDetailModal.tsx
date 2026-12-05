import React, { useEffect } from 'react';
import { ArrowLeftRight, Heart, MapPin, Minus, Package, Plus, Tag, X } from 'lucide-react';
import { useInvora } from '../lib/store';
import type { Material, TxType } from '../types/invora';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { StatusBadge } from './clay/ClayChip';
import { QrImage } from './QrImage';

interface MaterialDetailModalProps {
  material: Material | null;
  onClose: () => void;
  onQuickTransaction: (materialId: string, txType: Exclude<TxType, 'UNDO'>) => void;
  onQuickLabel: (materialId: string) => void;
  onSelectRack: (rackId: string) => void;
}

export const MaterialDetailModal: React.FC<MaterialDetailModalProps> = ({
  material,
  onClose,
  onQuickTransaction,
  onQuickLabel,
  onSelectRack,
}) => {
  const {
    permissions,
    pageAccess,
    plants,
    categories,
    storlocs,
    favoriteIds,
    toggleFavorite,
    getMaterialTotalStock,
    getMaterialStockHealth,
    getMaterialStockRows,
    getMaterialJalurStocks,
  } = useInvora();

  useEffect(() => {
    if (!material) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [material, onClose]);

  if (!material) return null;

  const total = getMaterialTotalStock(material.id);
  const status = getMaterialStockHealth(material.id);
  const rows = getMaterialStockRows(material.id);
  const jalurs = getMaterialJalurStocks(material.id);
  const plant = plants.find((p) => p.code === material.plant_code);
  const category = categories.find((c) => c.id === material.category_id);
  const defaultStorloc = storlocs.find((s) => s.id === material.default_storloc_id);
  const isFav = favoriteIds.includes(material.id);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#072E1E]/45 p-3 backdrop-blur-xs sm:items-center">
      <div className="clay-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-[#E8F6F0] px-3 py-1 font-mono text-xs font-extrabold text-[#0B5E3B]">
              {material.code}
            </span>
            <h3 className="mt-1.5 text-lg font-extrabold leading-snug text-[#0B5E3B]">{material.name}</h3>
            <p className="text-xs font-semibold text-[#4C6B5D]">
              {category?.name ?? '-'} • {plant?.code ?? material.plant_code} • {defaultStorloc?.name ?? '-'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFavorite(material.id)}
              aria-label="Toggle favorit"
              className={`flex h-11 w-11 items-center justify-center rounded-2xl transition-all active:scale-95 ${
                isFav ? 'bg-[#FDECEC] text-[#C62828]' : 'bg-[#E8F6F0] text-[#0B5E3B]'
              }`}
            >
              <Heart className="h-5 w-5" fill={isFav ? 'currentColor' : 'none'} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail barang"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <ClayCard variant="mint" padding="sm" className="mt-4 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">Total Stok Semua Jalur</p>
            <p className="text-3xl font-extrabold text-[#0B5E3B]">
              {total} <span className="text-sm font-bold">{material.unit}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={status} />
              {material.min_stock !== null && material.min_stock !== undefined && (
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-bold text-[#0B5E3B]">
                  Min: {material.min_stock}
                </span>
              )}
              {material.max_stock !== null && material.max_stock !== undefined && (
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-bold text-[#0B5E3B]">
                  Max: {material.max_stock}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col items-center">
            <QrImage value={`INVORA:ITEM:${material.code}`} size={86} />
            <span className="mt-1 text-[10px] font-bold text-[#0B5E3B]">QR Barang</span>
          </div>
        </ClayCard>

        {material.aliases.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#4C6B5D]">Alias:</span>
            {material.aliases.map((al) => (
              <span key={al} className="rounded-full bg-[#F5FBF8] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B5E3B]">
                {al}
              </span>
            ))}
          </div>
        )}

        {jalurs.length > 0 && (
          <div className="mt-4 space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <Package className="h-4 w-4" />
              Stok Jalur (Kode Barang • StorLoc • Plant)
            </h4>
            <div className="space-y-1.5">
              {jalurs.map((jl) => {
                const plColor = jl.plant?.color || '#0B5E3B';
                const slColor = jl.storloc?.color || '#2E7D32';
                return (
                  <div
                    key={jl.key}
                    className="flex items-center justify-between gap-2 rounded-2xl border-2 bg-[#E8F6F0] px-3.5 py-2.5 text-xs"
                    style={{ borderColor: slColor }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-md px-2 py-0.5 font-mono text-[10px] font-black tracking-wide text-white shadow-2xs"
                          style={{ backgroundColor: plColor }}
                        >
                          {jl.plantCode}
                        </span>
                        <span
                          className="rounded-md px-2 py-0.5 font-mono text-[10px] font-black tracking-wide text-white shadow-2xs"
                          style={{ backgroundColor: slColor }}
                        >
                          {jl.storloc?.code ?? '-'}
                        </span>
                        <span className="font-bold text-[#0B5E3B]">{jl.storloc?.name ?? ''}</span>
                      </div>
                      <p className="text-[11px] text-[#4C6B5D]">
                        Rak: {jl.racks.map((r) => `${r.rack?.code ?? '-'} (${r.qty})`).join(', ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-base font-extrabold text-[#0B5E3B]">{jl.totalQty}</p>
                      <p className="text-[10px] font-bold text-[#4C6B5D]">{material.unit}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
            <MapPin className="h-4 w-4" />
            Rincian Stok per Jalur & Rak (BIN Loc)
          </h4>
          {rows.length === 0 ? (
            <ClayCard variant="danger" padding="sm">
              <p className="text-xs font-bold">Belum ada stok di rak mana pun.</p>
            </ClayCard>
          ) : (
            <div className="space-y-2">
              {rows.map(({ stock, rack, storloc }) => (
                <button
                  key={stock.id}
                  type="button"
                  onClick={() => rack && onSelectRack(rack.id)}
                  className="clay-card flex w-full items-center justify-between p-3 text-left transition-transform active:scale-99"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-xl bg-[#0B5E3B] px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                        {rack?.code ?? '-'}
                      </span>
                      <span className="text-xs font-bold text-[#0B5E3B]">
                        {rack?.rack_name ?? 'Rak'} • {rack?.level ?? '-'}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#4C6B5D]">
                      {storloc?.color && (
                        <span
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                          style={{ backgroundColor: storloc.color }}
                        />
                      )}
                      {storloc?.code ?? '-'} — {storloc?.name ?? '-'} ({stock.plant_code})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-[#0B5E3B]">{stock.qty}</p>
                    <p className="text-[10px] font-bold text-[#4C6B5D]">{material.unit}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {(permissions.canTransact && pageAccess.transactions === 'full') || (permissions.canCreateMasterOrLabel && pageAccess.labels === 'full') ? (
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {permissions.canTransact && pageAccess.transactions === 'full' && (
              <>
                <ClayButton variant="primary" onClick={() => onQuickTransaction(material.id, 'IN')}>
                  <Plus className="h-4 w-4" />
                  Goods Receipt
                </ClayButton>
                <ClayButton variant="dark" onClick={() => onQuickTransaction(material.id, 'OUT')}>
                  <Minus className="h-4 w-4" />
                  Bonan / Keluar
                </ClayButton>
                <ClayButton variant="mint" onClick={() => onQuickTransaction(material.id, 'MUTATION')}>
                  <ArrowLeftRight className="h-4 w-4" />
                  Mutasi Rak
                </ClayButton>
              </>
            )}
            {permissions.canCreateMasterOrLabel && pageAccess.labels === 'full' && (
              <ClayButton variant="white" onClick={() => onQuickLabel(material.id)}>
                <Tag className="h-4 w-4" />
                Cetak Label
              </ClayButton>
            )}
          </div>
        ) : (
          <ClayCard variant="warn" padding="sm" className="mt-4 flex items-center gap-2.5">
            <Package className="h-5 w-5 shrink-0" />
            <p className="text-xs font-bold">
              Mode Guest hanya bisa melihat lokasi rak & stok per jalur. Masuk dengan NIK untuk transaksi atau cetak label.
            </p>
          </ClayCard>
        )}
      </div>
    </div>
  );
};
