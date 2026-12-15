import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Heart, MapPin, Minus, Package, Pencil, Plus, Save, Tag, Trash2, X } from 'lucide-react';
import { useInvora } from '../lib/store';
import type { Material, StockRecord, TxType } from '../types/invora';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { StatusBadge } from './clay/ClayChip';
import { ClayInput } from './clay/ClayInput';
import { ClaySearchSelect, type SearchSelectOption } from './clay/ClaySearchSelect';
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
    currentUser,
    permissions,
    pageAccess,
    categories,
    racks,
    storlocs,
    plants,
    favoriteIds,
    toggleFavorite,
    getMaterialTotalStock,
    getMaterialStockHealth,
    getMaterialStockRows,
    getMaterialJalurStocks,
    editStockCard,
    deleteStockCard,
    confirmAction,
    notify,
  } = useInvora();

  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editRackId, setEditRackId] = useState('');
  const [editStorlocId, setEditStorlocId] = useState('');
  const [editPlantCode, setEditPlantCode] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingStockId, setDeletingStockId] = useState<string | null>(null);

  const rackOptions = useMemo<SearchSelectOption[]>(
    () =>
      racks.map((r) => ({
        value: r.id,
        label: r.code,
        sublabel: `${r.rack_name} (${r.level})`,
      })),
    [racks]
  );

  const storlocOptions = useMemo<SearchSelectOption[]>(
    () =>
      storlocs.map((s) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      })),
    [storlocs]
  );

  const plantOptions = useMemo<SearchSelectOption[]>(
    () =>
      plants.map((p) => ({
        value: p.code,
        label: `${p.code} - ${p.name}`,
      })),
    [plants]
  );

  useEffect(() => {
    setEditingStockId(null);
    setEditReason('');
  }, [material?.id]);

  useEffect(() => {
    if (!material) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [material, onClose]);

  if (!material) return null;

  const canEditStock = Boolean(currentUser) && (pageAccess.binloc === 'full' || pageAccess.transactions === 'full');
  const canDeleteJalurStock = Boolean(currentUser && (currentUser.role === 'admin' || currentUser.role === 'pengawas'));

  const handleDeleteStockRow = async (
    stock: StockRecord,
    rackCode: string,
    storlocCode: string
  ) => {
    const ok = await confirmAction({
      title: 'Hapus Stok Jalur pada Rak?',
      message: `Hapus stok jalur ${material.code} di Rak ${rackCode} (${storlocCode} • ${stock.plant_code}) dengan qty ${stock.qty} ${material.unit}? Rak lain tidak akan terhapus.`,
      confirmLabel: 'Ya, Hapus',
      danger: true,
    });
    if (!ok) return;

    setDeletingStockId(stock.id);
    const res = await deleteStockCard(stock.id);
    setDeletingStockId(null);

    if (!res.ok) {
      notify({
        type: 'error',
        title: 'Hapus Stok Jalur Gagal',
        message: res.error || 'Gagal menghapus stok jalur.',
        prominent: true,
      });
      return;
    }

    if (editingStockId === stock.id) {
      setEditingStockId(null);
    }
    notify({
      type: 'success',
      title: 'Stok Jalur Dihapus',
      message: `Stok jalur ${material.code} di Rak ${rackCode} (${storlocCode} • ${stock.plant_code}) berhasil dihapus.`,
      prominent: true,
    });
  };

  const startEditStock = (stock: StockRecord) => {
    setEditingStockId(stock.id);
    setEditRackId(stock.rack_id);
    setEditStorlocId(stock.storloc_id);
    setEditPlantCode(stock.plant_code);
    setEditQty(String(stock.qty));
    setEditReason('');
  };

  const handleSaveStockEdit = async (origStock: StockRecord) => {
    const missing: string[] = [];
    if (!editRackId.trim()) missing.push('Rak');
    if (!editStorlocId.trim()) missing.push('StorLoc');
    if (!editPlantCode.trim()) missing.push('Plant');
    if (editQty.trim() === '') missing.push('Qty');
    if (!editReason.trim()) missing.push('Alasan Perubahan');
    if (missing.length > 0) {
      notify({
        type: 'error',
        title: 'Edit Kartu Stok',
        message: `${missing.join(', ')} wajib diisi.`,
        prominent: true,
      });
      return;
    }

    const parsedQty = Number(editQty);
    if (!Number.isInteger(parsedQty) || parsedQty < 0) {
      notify({
        type: 'error',
        title: 'Edit Kartu Stok',
        message: 'Qty harus berupa angka bulat minimal 0.',
        prominent: true,
      });
      return;
    }

    const targetRack = racks.find((r) => r.id === editRackId);
    const targetSl = storlocs.find((s) => s.id === editStorlocId);
    const ok = await confirmAction({
      title: 'Konfirmasi Edit Kartu Stok',
      message: `Simpan perubahan kartu stok ${material.code} ke Rak ${targetRack?.code ?? '-'} (${targetSl?.code ?? '-'} • ${editPlantCode}) dengan Qty ${origStock.qty} → ${parsedQty} ${material.unit}?`,
      confirmLabel: 'Ya, Simpan',
      danger: false,
    });
    if (!ok) return;

    setSavingEdit(true);
    const res = await editStockCard(origStock.id, {
      rackId: editRackId,
      storlocId: editStorlocId,
      plantCode: editPlantCode,
      qty: parsedQty,
      reason: editReason.trim(),
    });
    setSavingEdit(false);

    if (!res.ok) {
      notify({
        type: 'error',
        title: 'Edit Kartu Stok Gagal',
        message: res.error || 'Gagal menyimpan perubahan kartu stok.',
        prominent: true,
      });
      return;
    }

    setEditingStockId(null);
    setEditReason('');
    notify({
      type: 'success',
      title: 'Kartu Stok Diperbarui',
      message: `Kartu stok ${material.code} (${targetRack?.code ?? '-'}) berhasil diperbarui menjadi ${parsedQty} ${material.unit}.`,
      prominent: true,
    });
  };

  const total = getMaterialTotalStock(material.id);
  const status = getMaterialStockHealth(material.id);
  const rows = getMaterialStockRows(material.id);
  const jalurs = getMaterialJalurStocks(material.id);
  const category = categories.find((c) => c.id === material.category_id);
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
              {category?.name ?? '-'} • {material.unit}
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
              {rows.map(({ stock, rack, storloc }) => {
                const isEditing = editingStockId === stock.id;
                return (
                  <div key={stock.id} className="clay-card p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => rack && onSelectRack(rack.id)}
                        className="min-w-0 flex-1 text-left transition-transform active:scale-99"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded-xl bg-[#0B5E3B] px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                            {rack?.code ?? '-'}
                          </span>
                          <span className="truncate text-xs font-bold text-[#0B5E3B]">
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
                          <span className="truncate">
                            {storloc?.code ?? '-'} - {storloc?.name ?? '-'} ({stock.plant_code})
                          </span>
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right">
                          <p className="text-lg font-extrabold leading-tight text-[#0B5E3B]">{stock.qty}</p>
                          <p className="text-[10px] font-bold text-[#4C6B5D]">{material.unit}</p>
                        </div>
                        {canEditStock && (
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingStockId(null) : startEditStock(stock))}
                            aria-label={`Edit kartu stok rak ${rack?.code ?? '-'}`}
                            className={`flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                              isEditing
                                ? 'bg-[#0B5E3B] text-white'
                                : 'bg-[#E8F6F0] text-[#0B5E3B] hover:bg-[#D4EFE4]'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                        )}
                        {canDeleteJalurStock && (
                          <button
                            type="button"
                            disabled={deletingStockId === stock.id}
                            onClick={() =>
                              void handleDeleteStockRow(stock, rack?.code ?? '-', storloc?.code ?? '-')
                            }
                            aria-label={`Hapus stok jalur rak ${rack?.code ?? '-'}`}
                            title={`Hapus stok jalur rak ${rack?.code ?? '-'}`}
                            className="flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828] transition-colors hover:bg-[#F9D6D6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C62828] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="space-y-3 rounded-2xl border border-[#A7D7C5] bg-[#F5FBF8] p-3">
                        <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                          Edit Kartu Stok ({rack?.code ?? '-'})
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <ClaySearchSelect
                            label="Rak (Wajib)"
                            placeholder="Pilih Rak..."
                            value={editRackId}
                            options={rackOptions}
                            onChange={setEditRackId}
                          />
                          <ClaySearchSelect
                            label="StorLoc (Wajib)"
                            placeholder="Pilih StorLoc..."
                            value={editStorlocId}
                            options={storlocOptions}
                            onChange={setEditStorlocId}
                          />
                          <ClaySearchSelect
                            label="Plant (Wajib)"
                            placeholder="Pilih Plant..."
                            value={editPlantCode}
                            options={plantOptions}
                            onChange={setEditPlantCode}
                          />
                          <ClayInput
                            label={`Qty Stok (${material.unit}) (Wajib)`}
                            type="number"
                            min={0}
                            required
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                          />
                        </div>
                        <ClayInput
                          label="Alasan Perubahan (Wajib)"
                          placeholder="Contoh: Koreksi hitung fisik / pindah lokasi rak..."
                          required
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <ClayButton
                            variant="white"
                            disabled={savingEdit}
                            onClick={() => setEditingStockId(null)}
                            className="min-h-[40px] px-3 text-xs"
                          >
                            Batal
                          </ClayButton>
                          <ClayButton
                            variant="primary"
                            disabled={savingEdit}
                            onClick={() => void handleSaveStockEdit(stock)}
                            className="min-h-[40px] px-3.5 text-xs"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {savingEdit ? 'Menyimpan...' : 'Simpan Kartu Stok'}
                          </ClayButton>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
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
