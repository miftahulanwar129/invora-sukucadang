import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Layers,
  Lock,
  MapPin,
  Plus,
  Printer,
  QrCode,
  Square,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { QrImage } from '../components/QrImage';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput, ClaySelect } from '../components/clay/ClayInput';
import { ClaySearchSelect, type SearchSelectOption } from '../components/clay/ClaySearchSelect';
import { useInvora } from '../lib/store';
import type { CreateLabelItemInput, MaterialLabel } from '../types/invora';

interface LabelsPageProps {
  initialMaterialId?: string;
}

interface PreviewLabelInstance {
  instanceId: string;
  label: MaterialLabel;
  categoryId?: string;
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#FFFFFF';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#FFFFFF';
}

function buildLabelFrameBackground(plColor: string, slColor: string, catColor?: string): string {
  if (catColor) {
    return `linear-gradient(90deg, ${plColor} 0%, ${plColor} 26%, ${slColor} 26%, ${slColor} 70%, ${catColor} 70%, ${catColor} 100%)`;
  }
  return `linear-gradient(90deg, ${plColor} 0%, ${plColor} 32%, ${slColor} 32%, ${slColor} 100%)`;
}

export const LabelsPage: React.FC<LabelsPageProps> = ({ initialMaterialId = '' }) => {
  const {
    currentUser,
    pageAccess,
    materials,
    categories,
    storlocs,
    plants,
    racks,
    labels,
    getMaterialStockRows,
    getMaterialTotalStock,
    createLabelsBatch,
    logoutToAuthScreen,
    notify,
    confirmAction,
  } = useInvora();

  const [tab, setTab] = useState<'material-label' | 'rack-qr' | 'item-qr'>('material-label');
  const [materialId, setMaterialId] = useState(initialMaterialId);
  const [labelCategoryId, setLabelCategoryId] = useState('');
  const [rackId, setRackId] = useState('');
  const [storlocId, setStorlocId] = useState('');
  const [qty, setQty] = useState('1');
  const [copies, setCopies] = useState('1');
  const [requesterName, setRequesterName] = useState('');
  const [notes, setNotes] = useState('');

  const [draftQueue, setDraftQueue] = useState<(CreateLabelItemInput & { id: string; categoryId?: string })[]>([]);
  const previewStorageKey = `invora_label_preview_${currentUser?.nik || 'guest'}`;
  const [previewItems, setPreviewItems] = useState<PreviewLabelInstance[]>(() => {
    try {
      const raw = localStorage.getItem(`invora_label_preview_${currentUser?.nik || 'guest'}`);
      if (raw) {
        const parsed = JSON.parse(raw) as PreviewLabelInstance[] | { items?: PreviewLabelInstance[] };
        const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : null;
        if (items) return items;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const previewSeededRef = useRef(false);
  const previewHydratedFromStorageRef = useRef(false);
  const [selectedPreviewIds, setSelectedPreviewIds] = useState<string[]>([]);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMatId, setQuickAddMatId] = useState('');
  const [labelPlantCode, setLabelPlantCode] = useState('');
  const [rackPlantCode, setRackPlantCode] = useState('');
  const [paperTemplate, setPaperTemplate] = useState<'label-103' | 'a4'>(() => {
    try {
      return localStorage.getItem('invora_label_paper_template') === 'a4' ? 'a4' : 'label-103';
    } catch {
      return 'label-103';
    }
  });
  const [selectedRackIds, setSelectedRackIds] = useState<string[]>(() => racks.slice(0, 4).map((r) => r.id));
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(() => materials.slice(0, 4).map((m) => m.id));
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('invora_label_paper_template', paperTemplate);
    } catch {
      // ignore storage errors
    }
  }, [paperTemplate]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(previewStorageKey);
      if (raw !== null) {
        previewSeededRef.current = true;
        previewHydratedFromStorageRef.current = true;
        const parsed = JSON.parse(raw) as PreviewLabelInstance[] | { items?: PreviewLabelInstance[] };
        const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
        setPreviewItems(items);
        return;
      }
    } catch {
      // ignore storage errors
    }
    previewHydratedFromStorageRef.current = true;
  }, [previewStorageKey]);

  useEffect(() => {
    if (!previewSeededRef.current && previewHydratedFromStorageRef.current && labels.length > 0) {
      previewSeededRef.current = true;
      setPreviewItems(labels.slice(0, 6).map((label) => ({ instanceId: crypto.randomUUID(), label })));
    }
  }, [labels]);

  useEffect(() => {
    if (!previewSeededRef.current) return;
    try {
      localStorage.setItem(previewStorageKey, JSON.stringify({ items: previewItems }));
    } catch {
      // ignore storage errors
    }
  }, [previewItems, previewStorageKey]);

  useEffect(() => {
    if (initialMaterialId) {
      setMaterialId(initialMaterialId);
      const mat = materials.find((m) => m.id === initialMaterialId);
      if (mat) setStorlocId(mat.default_storloc_id);
    }
  }, [initialMaterialId, materials]);

  const materialOptions = useMemo<SearchSelectOption[]>(
    () =>
      materials.map((m) => ({
        value: m.id,
        label: `${m.code} - ${m.name}`,
        badge: m.unit,
        keywords: m.aliases.join(' '),
      })),
    [materials]
  );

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

  useEffect(() => {
    if (feedback) {
      notify({
        type: feedback.ok ? 'success' : 'error',
        title: feedback.ok ? 'Label & QR' : 'Perhatian Label',
        message: feedback.msg,
        prominent: !feedback.msg.includes('daftar cetak'),
      });
    }
  }, [feedback, notify]);

  const plantsByCode = useMemo(() => new Map(plants.map((p) => [p.code, p])), [plants]);
  const storlocsById = useMemo(() => new Map(storlocs.map((s) => [s.id, s])), [storlocs]);
  const materialsById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const isReadOnlyLabel = pageAccess.labels === 'read';

  if (pageAccess.labels === 'none' || !currentUser) {
    return (
      <ClayCard padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#FFF5D9] text-[#7A4B00]">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0B5E3B]">Cetak Label & QR Tidak Diizinkan</h2>
        <p className="text-xs text-[#4C6B5D]">Akun Anda tidak memiliki izin akses halaman Label & QR.</p>
        <ClayButton variant="primary" fullWidth onClick={() => void logoutToAuthScreen()}>
          Masuk dengan NIK
        </ClayButton>
      </ClayCard>
    );
  }

  const chosenMaterial = materials.find((m) => m.id === materialId);
  const chosenStockRows = useMemo(
    () => (materialId ? getMaterialStockRows(materialId).sort((a, b) => b.stock.qty - a.stock.qty) : []),
    [getMaterialStockRows, materialId]
  );
  const chosenTotalStock = useMemo(
    () => (materialId ? getMaterialTotalStock(materialId) : 0),
    [getMaterialTotalStock, materialId]
  );
  const chosenLabelRecommendations = useMemo(() => {
    if (!materialId) return [];
    const seen = new Set(chosenStockRows.map((row) => `${row.stock.plant_code}::${row.stock.storloc_id}::${row.stock.rack_id}`));
    const list: { key: string; plantCode: string; storlocId: string; storlocCode: string; rackId: string; rackCode: string }[] = [];
    for (const lbl of labels) {
      if (lbl.material_id !== materialId || !lbl.rack_id || !lbl.rack_code) continue;
      const key = `${lbl.plant_code}::${lbl.storloc_id}::${lbl.rack_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        key,
        plantCode: lbl.plant_code,
        storlocId: lbl.storloc_id,
        storlocCode: lbl.storloc_code,
        rackId: lbl.rack_id,
        rackCode: lbl.rack_code,
      });
      if (list.length >= 4) break;
    }
    return list;
  }, [chosenStockRows, labels, materialId]);

  const validateLabelForm = (): { ok: true; item: CreateLabelItemInput; count: number } | { ok: false; msg: string } => {
    if (!materialId) return { ok: false, msg: 'Kode Barang wajib dipilih.' };
    if (!rackId) return { ok: false, msg: 'Kode Rak wajib dipilih.' };
    if (!labelPlantCode) return { ok: false, msg: 'Plant wajib dipilih.' };
    if (!storlocId) return { ok: false, msg: 'StorLoc wajib dipilih.' };
    const parsedQty = Math.floor(Number(qty));
    if (qty.trim() === '' || !Number.isFinite(parsedQty) || parsedQty < 1) {
      return { ok: false, msg: 'Qty di Label wajib diisi minimal 1.' };
    }
    const count = Math.floor(Number(copies));
    if (copies.trim() === '' || !Number.isFinite(count) || count < 1 || count > 30) {
      return { ok: false, msg: 'Jumlah Stiker wajib diisi antara 1 sampai 30.' };
    }
    if (!requesterName.trim()) {
      return { ok: false, msg: 'User / Nama Pemesan wajib diisi.' };
    }
    if (!notes.trim()) {
      return { ok: false, msg: 'Keterangan wajib diisi.' };
    }
    return {
      ok: true,
      count,
      item: {
        materialId,
        rackId,
        storlocId,
        plantCode: labelPlantCode,
        qty: parsedQty,
        requesterName: requesterName.trim(),
        notes: notes.trim(),
      },
    };
  };

  const handleAddDraft = () => {
    setFeedback(null);
    const check = validateLabelForm();
    if (!check.ok) {
      setFeedback({ ok: false, msg: check.msg });
      return;
    }

    const newEntries = Array.from({ length: check.count }, () => ({
      id: crypto.randomUUID(),
      ...check.item,
      categoryId: labelCategoryId,
    }));

    setDraftQueue((prev) => [...prev, ...newEntries]);
    setCopies('1');
    setFeedback({ ok: true, msg: `${check.count} item label ditambahkan ke daftar cetak.` });
  };

  const handleSaveAndPreview = async () => {
    setFeedback(null);
    let itemsToProcess: CreateLabelItemInput[] = [];
    let categoryIdsToApply: (string | undefined)[] = [];
    if (draftQueue.length > 0) {
      itemsToProcess = draftQueue.map(({ materialId: mId, rackId: rId, storlocId: sId, plantCode: pCode, qty: q, requesterName: req, notes: n }) => ({
        materialId: mId,
        rackId: rId,
        storlocId: sId,
        plantCode: pCode || labelPlantCode || plants[0]?.code || '',
        qty: q,
        requesterName: req,
        notes: n,
      }));
      categoryIdsToApply = draftQueue.map((d) => d.categoryId);
    } else {
      const check = validateLabelForm();
      if (!check.ok) {
        setFeedback({ ok: false, msg: check.msg });
        return;
      }
      itemsToProcess = Array.from({ length: check.count }, () => ({ ...check.item }));
      categoryIdsToApply = Array.from({ length: check.count }, () => labelCategoryId);
    }

    const ok = await confirmAction({
      title: 'Konfirmasi Simpan Label',
      message: `Simpan ${itemsToProcess.length} label material ke database dan tambahkan ke pratinjau cetak?`,
      confirmLabel: 'Ya, Simpan',
      danger: false,
    });
    if (!ok) return;

    setSaving(true);
    const res = await createLabelsBatch({ items: itemsToProcess });
    setSaving(false);

    if (!res.ok || !res.labels) {
      setFeedback({ ok: false, msg: res.error || 'Gagal membuat label.' });
      return;
    }

    const newInstances: PreviewLabelInstance[] = res.labels.map((label, idx) => ({
      instanceId: crypto.randomUUID(),
      label,
      categoryId: categoryIdsToApply[idx],
    }));
    previewSeededRef.current = true;
    setPreviewItems((prev) => [...newInstances, ...prev]);
    setDraftQueue([]);
    setFeedback({
      ok: true,
      msg: `${res.labels.length} stiker ${
        paperTemplate === 'a4' ? 'Kertas A4 (63×35 mm • 3×7)' : 'Label 103 (63×31 mm • 3×4)'
      } ditambahkan ke pratinjau.`,
    });
  };

  const handleDuplicatePreview = (item: PreviewLabelInstance) => {
    setPreviewItems((prev) => {
      const idx = prev.findIndex((p) => p.instanceId === item.instanceId);
      const copy: PreviewLabelInstance = {
        instanceId: crypto.randomUUID(),
        label: item.label,
        categoryId: item.categoryId,
      };
      if (idx < 0) return [copy, ...prev];
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const handleQuickAddPreview = async () => {
    const targetMatId = quickAddMatId || materialId || materials[0]?.id;
    if (!targetMatId) return;
    const mat = materials.find((m) => m.id === targetMatId);
    const ok = await confirmAction({
      title: 'Konfirmasi Tambah Label Cepat',
      message: `Tambahkan 1 label material ${mat?.code ?? targetMatId} ke database dan pratinjau cetak?`,
      confirmLabel: 'Ya, Tambah',
      danger: false,
    });
    if (!ok) return;
    setSaving(true);
    const res = await createLabelsBatch({
      items: [
        {
          materialId: targetMatId,
          storlocId: mat?.default_storloc_id || storlocs[0]?.id || 'sl-mek',
          qty: 1,
          requesterName: '',
          notes: '',
        },
      ],
    });
    setSaving(false);
    if (!res.ok || !res.labels) {
      setFeedback({ ok: false, msg: res.error || 'Gagal menambah label ke pratinjau.' });
      return;
    }
    const added = res.labels.map((label) => ({ instanceId: crypto.randomUUID(), label }));
    previewSeededRef.current = true;
    setPreviewItems((prev) => [...added, ...prev]);
    setQuickAddOpen(false);
    setQuickAddMatId('');
    setFeedback({ ok: true, msg: `Stiker ${added[0]?.label.material_code ?? ''} ditambahkan ke pratinjau.` });
  };

  const handleDeletePreviewItem = async (item: PreviewLabelInstance) => {
    const ok = await confirmAction({
      title: 'Hapus dari Pratinjau',
      message: `Keluarkan label ${item.label.material_code} (${item.label.material_name}) dari daftar pratinjau? Data QR di database tetap tersimpan agar stiker yang sudah dicetak tetap dapat di-scan.`,
      confirmLabel: 'Ya, Keluarkan',
      danger: true,
    });
    if (!ok) return;
    setPreviewItems((prev) => prev.filter((p) => p.instanceId !== item.instanceId));
    setSelectedPreviewIds((prev) => prev.filter((id) => id !== item.instanceId));
    setFeedback({ ok: true, msg: `Stiker ${item.label.material_code} dihapus dari pratinjau (QR tetap aktif untuk scan).` });
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedPreviewIds.length === 0) return;
    const ok = await confirmAction({
      title: 'Hapus Terpilih dari Pratinjau',
      message: `Keluarkan ${selectedPreviewIds.length} label yang ditandai dari daftar pratinjau? Data QR di database tetap tersimpan agar stiker yang sudah dicetak tetap dapat di-scan.`,
      confirmLabel: 'Ya, Keluarkan Semua',
      danger: true,
    });
    if (!ok) return;
    const selectedSet = new Set(selectedPreviewIds);
    const removedCount = previewItems.filter((p) => selectedSet.has(p.instanceId)).length;
    setPreviewItems((prev) => prev.filter((p) => !selectedSet.has(p.instanceId)));
    setSelectedPreviewIds([]);
    setFeedback({ ok: true, msg: `${removedCount} stiker label dihapus dari pratinjau (QR tetap aktif untuk scan).` });
  };

  const handleConfirmPrint = async (labelDesc: string) => {
    const ok = await confirmAction({
      title: 'Konfirmasi Cetak',
      message: `Lanjutkan membuka dialog cetak / PDF untuk ${labelDesc}?`,
      confirmLabel: 'Ya, Cetak',
      danger: false,
    });
    if (!ok) return;
    const root = document.documentElement;
    const wasDark = root.classList.contains('dark');
    if (wasDark) {
      root.classList.remove('dark');
      const restoreDark = () => {
        root.classList.add('dark');
      };
      window.addEventListener('afterprint', restoreDark, { once: true });
      window.print();
      window.setTimeout(() => {
        if (!root.classList.contains('dark')) root.classList.add('dark');
      }, 1500);
      return;
    }
    window.print();
  };

  const togglePreviewSelection = (instanceId: string) => {
    setSelectedPreviewIds((prev) =>
      prev.includes(instanceId) ? prev.filter((id) => id !== instanceId) : [...prev, instanceId]
    );
  };

  const allPreviewSelected =
    previewItems.length > 0 && previewItems.every((item) => selectedPreviewIds.includes(item.instanceId));

  const toggleSelectAllPreview = () => {
    if (allPreviewSelected) setSelectedPreviewIds([]);
    else setSelectedPreviewIds(previewItems.map((item) => item.instanceId));
  };

  const toggleRackSelection = (id: string) => {
    setSelectedRackIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleItemSelection = (id: string) => {
    setSelectedItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <ClayCard variant="dark" padding="md" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-white">Cetak Label & QR</h1>
            <p className="text-xs text-[#D4EFE4]">Multi-cetak label material (QR auto-isi form transaksi), QR Rak & QR Barang</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isReadOnlyLabel && (
              <span className="rounded-full bg-[#FFF5D9] px-3 py-1 text-xs font-extrabold text-[#7A4B00]">
                Mode Read Only
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-[#A7D7C5]">
              <UserCheck className="h-3.5 w-3.5" />
              {currentUser.name}
            </span>
          </div>
        </ClayCard>

        <div className="grid grid-cols-3 gap-2">
          <ClayButton
            variant={tab === 'material-label' ? 'primary' : 'white'}
            onClick={() => setTab('material-label')}
            className="px-2 text-xs"
          >
            <Tag className="h-4 w-4" />
            Label Material
          </ClayButton>
          <ClayButton
            variant={tab === 'rack-qr' ? 'primary' : 'white'}
            onClick={() => setTab('rack-qr')}
            className="px-2 text-xs"
          >
            <Layers className="h-4 w-4" />
            QR Rak
          </ClayButton>
          <ClayButton
            variant={tab === 'item-qr' ? 'primary' : 'white'}
            onClick={() => setTab('item-qr')}
            className="px-2 text-xs"
          >
            <QrCode className="h-4 w-4" />
            QR Barang
          </ClayButton>
        </div>

        {/* Notifikasi simpan & peringatan tampil via Gooey Drop global */}

        {tab === 'material-label' && !isReadOnlyLabel && (
          <ClayCard className="space-y-3.5">
            <div className="grid gap-3 md:grid-cols-2">
              <ClaySearchSelect
                label="Kode Barang (Wajib)"
                value={materialId}
                options={materialOptions}
                onChange={(val) => {
                  setMaterialId(val);
                  const mat = materials.find((m) => m.id === val);
                  const topRow = getMaterialStockRows(val).sort((a, b) => b.stock.qty - a.stock.qty)[0];
                  if (topRow) {
                    setRackId(topRow.stock.rack_id);
                    setStorlocId(topRow.stock.storloc_id);
                    setLabelPlantCode(topRow.stock.plant_code);
                    setLabelCategoryId(mat?.category_id ?? '');
                  } else if (mat) {
                    setRackId('');
                    setStorlocId(mat.default_storloc_id);
                    setLabelPlantCode(mat.plant_code);
                    setLabelCategoryId(mat.category_id ?? '');
                  }
                }}
              />
              <ClaySearchSelect
                label="Kode Rak (Wajib)"
                placeholder="Pilih Kode Rak..."
                value={rackId}
                options={rackOptions}
                onChange={(val) => {
                  setRackId(val);
                }}
              />
            </div>

            {chosenMaterial && (
              <div className="space-y-2.5 rounded-2xl border border-[#A7D7C5]/80 bg-[#F5FBF8] p-3.5 text-xs text-[#0B5E3B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold">
                      <span className="font-mono">{chosenMaterial.code}</span> - {chosenMaterial.name}
                    </p>
                    <p className="text-[11px] text-[#4C6B5D]">
                      Operator: <strong>{currentUser.name} ({currentUser.nik})</strong>
                    </p>
                  </div>
                  <span className="rounded-full bg-[#0B5E3B] px-3 py-1 text-[11px] font-extrabold text-white">
                    Total Stok Saat Ini: {chosenTotalStock} {chosenMaterial.unit}
                  </span>
                </div>

                {(chosenStockRows.length > 0 || chosenLabelRecommendations.length > 0) ? (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                      <MapPin className="h-3.5 w-3.5" />
                      Lokasi Tersimpan &amp; Rekomendasi Kode Rak (Klik untuk pilih)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {chosenStockRows.map(({ stock, rack, storloc }) => {
                        const active =
                          rackId === stock.rack_id &&
                          storlocId === stock.storloc_id &&
                          labelPlantCode === stock.plant_code;
                        return (
                          <button
                            key={stock.id}
                            type="button"
                            onClick={() => {
                              setRackId(stock.rack_id);
                              setStorlocId(stock.storloc_id);
                              setLabelPlantCode(stock.plant_code);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
                              active
                                ? 'border-[#0B5E3B] bg-[#0B5E3B] text-white shadow-xs'
                                : 'border-[#A7D7C5] bg-white text-[#0B5E3B] hover:bg-[#E8F6F0]'
                            }`}
                          >
                            <span className="font-mono">Rak {rack?.code ?? '-'}</span>
                            <span className="opacity-75">•</span>
                            <span>{storloc?.code ?? '-'}</span>
                            <span className="opacity-75">•</span>
                            <span>{stock.plant_code}</span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                                active ? 'bg-white/20 text-white' : 'bg-[#E8F6F0] text-[#0B5E3B]'
                              }`}
                            >
                              Stok: {stock.qty} {chosenMaterial.unit}
                            </span>
                          </button>
                        );
                      })}
                      {chosenLabelRecommendations.map((rec) => {
                        const active =
                          rackId === rec.rackId &&
                          storlocId === rec.storlocId &&
                          labelPlantCode === rec.plantCode;
                        return (
                          <button
                            key={rec.key}
                            type="button"
                            onClick={() => {
                              setRackId(rec.rackId);
                              setStorlocId(rec.storlocId);
                              setLabelPlantCode(rec.plantCode);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-all active:scale-95 ${
                              active
                                ? 'border-[#0B5E3B] bg-[#0B5E3B] text-white shadow-xs'
                                : 'border-dashed border-[#A7D7C5] bg-white text-[#4C6B5D] hover:bg-[#E8F6F0] hover:text-[#0B5E3B]'
                            }`}
                          >
                            <span className="font-mono">Rak {rec.rackCode}</span>
                            <span>• {rec.storlocCode}</span>
                            <span>• {rec.plantCode}</span>
                            <span className="text-[10px] opacity-80">(Riwayat Label)</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] font-semibold text-[#7A4B00]">
                    Barang ini belum memiliki lokasi stok tersimpan. Silakan pilih Kode Rak dan StorLoc di bawah.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <ClaySelect
                label="Kategori"
                value={labelCategoryId}
                onChange={(e) => setLabelCategoryId(e.target.value)}
              >
                <option value="">-- Tanpa Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </ClaySelect>
              <ClaySelect
                label="Plant (Wajib)"
                value={labelPlantCode}
                onChange={(e) => setLabelPlantCode(e.target.value)}
              >
                <option value="">-- Pilih Plant --</option>
                {plants.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} - {p.name}
                  </option>
                ))}
              </ClaySelect>
              <ClaySearchSelect
                label="StorLoc (Wajib)"
                placeholder="Pilih StorLoc..."
                value={storlocId}
                options={storlocOptions}
                onChange={setStorlocId}
              />
              <ClayInput
                label="Qty di Label (Wajib)"
                type="number"
                min={1}
                placeholder="Minimal 1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
              <ClayInput
                label="Jumlah Stiker / Salinan (Wajib)"
                type="number"
                min={1}
                max={30}
                value={copies}
                onChange={(e) => setCopies(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ClayInput
                label="User / Nama Pemesan (Wajib)"
                placeholder="Masukkan nama user / pemesan..."
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
              />
              <ClayInput
                label="Keterangan (Wajib)"
                placeholder="Masukkan keterangan label..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ClayButton variant="mint" onClick={handleAddDraft}>
                <Plus className="h-4 w-4" />
                Tambah ke Daftar ({draftQueue.length})
              </ClayButton>
              <ClayButton variant="primary" onClick={() => void handleSaveAndPreview()} disabled={saving}>
                <Printer className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan & Tambah ke Pratinjau'}
              </ClayButton>
            </div>

            {draftQueue.length > 0 && (
              <div className="space-y-2 rounded-2xl bg-[#F5FBF8] p-3">
                <p className="text-xs font-extrabold text-[#0B5E3B]">Antrean Multi-Cetak ({draftQueue.length} Stiker)</p>
                {draftQueue.map((item) => {
                  const mat = materials.find((m) => m.id === item.materialId);
                  const sl = storlocs.find((s) => s.id === item.storlocId);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white p-2.5 text-xs shadow-2xs"
                    >
                      <div>
                        <p className="font-extrabold text-[#0B5E3B]">
                          {mat?.code} - {mat?.name}
                        </p>
                        <p className="text-[#4C6B5D]">
                          {sl?.code ?? '-'} • Qty: {item.qty ?? 1}
                          {item.requesterName ? ` • User: ${item.requesterName}` : ''}
                          {item.notes ? ` • Ket: ${item.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftQueue((prev) => prev.filter((x) => x.id !== item.id))}
                        aria-label={`Hapus antrean ${mat?.code ?? item.materialId}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </ClayCard>
        )}

        {tab === 'rack-qr' && (
          <ClayCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase text-[#0B5E3B]">Pilih Rak untuk Dicetak ({selectedRackIds.length})</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-[#E8F6F0] p-1 text-[11px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setPaperTemplate('label-103')}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1 transition ${
                      paperTemplate === 'label-103' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    Label 103
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperTemplate('a4')}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1 transition ${
                      paperTemplate === 'a4' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    A4
                  </button>
                </div>
                <ClayButton
                  variant="primary"
                  onClick={() => void handleConfirmPrint(`QR Rak - ${paperTemplate === 'a4' ? 'A4' : 'Label 103'} (${selectedRackIds.length} rak)`)}
                  className="px-3 text-xs"
                >
                  <Printer className="h-4 w-4" />
                  Cetak / PDF
                </ClayButton>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {racks.map((r) => {
                const active = selectedRackIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRackSelection(r.id)}
                    className={`min-h-[44px] rounded-2xl border p-2 text-left text-xs font-bold ${
                      active ? 'border-[#2E7D32] bg-[#E8F6F0] text-[#0B5E3B]' : 'border-gray-200 bg-white text-[#4C6B5D]'
                    }`}
                  >
                    <p className="font-mono font-extrabold">{r.code}</p>
                    <p className="text-[11px]">{r.rack_name}</p>
                  </button>
                );
              })}
            </div>
          </ClayCard>
        )}

        {tab === 'item-qr' && (
          <ClayCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase text-[#0B5E3B]">
                1 Kode Barang = 1 QR Statis ({selectedItemIds.length})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-[#E8F6F0] p-1 text-[11px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setPaperTemplate('label-103')}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1 transition ${
                      paperTemplate === 'label-103' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    Label 103
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperTemplate('a4')}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1 transition ${
                      paperTemplate === 'a4' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    A4
                  </button>
                </div>
                <ClayButton
                  variant="primary"
                  onClick={() => void handleConfirmPrint(`QR Barang - ${paperTemplate === 'a4' ? 'A4' : 'Label 103'} (${selectedItemIds.length} barang)`)}
                  className="px-3 text-xs"
                >
                  <Printer className="h-4 w-4" />
                  Cetak / PDF
                </ClayButton>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {materials.map((m) => {
                const active = selectedItemIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleItemSelection(m.id)}
                    className={`min-h-[44px] rounded-2xl border p-2.5 text-left text-xs font-bold ${
                      active ? 'border-[#2E7D32] bg-[#E8F6F0] text-[#0B5E3B]' : 'border-gray-200 bg-white text-[#4C6B5D]'
                    }`}
                  >
                    <p className="font-mono font-extrabold">{m.code}</p>
                    <p className="truncate text-[11px]">{m.name}</p>
                  </button>
                );
              })}
            </div>
          </ClayCard>
        )}
      </div>

      <div className="print-only-area space-y-3">
        {tab === 'material-label' && !isReadOnlyLabel && (
          <>
            <div className="no-print space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold uppercase text-[#0B5E3B]">
                    Pratinjau Stiker Label Material ({previewItems.length})
                  </h2>
                  <span className="mt-0.5 inline-block rounded-full bg-[#E8F6F0] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
                    {paperTemplate === 'a4'
                      ? 'Kertas A4 (63 × 35 mm • 3 Kolom × 7 Baris • 21/lembar)'
                      : 'Label 103 (63 × 31 mm • 3 Kolom × 4 Baris • 12/lembar)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-[#E8F6F0] p-1 text-xs font-extrabold" role="group" aria-label="Pilih Template Kertas">
                    <button
                      type="button"
                      onClick={() => setPaperTemplate('label-103')}
                      className={`min-h-[38px] rounded-lg px-3 py-1 transition ${
                        paperTemplate === 'label-103' ? 'bg-[#0B5E3B] text-white shadow-2xs' : 'text-[#0B5E3B]'
                      }`}
                    >
                      Label 103
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperTemplate('a4')}
                      className={`min-h-[38px] rounded-lg px-3 py-1 transition ${
                        paperTemplate === 'a4' ? 'bg-[#0B5E3B] text-white shadow-2xs' : 'text-[#0B5E3B]'
                      }`}
                    >
                      A4
                    </button>
                  </div>
                  {!isReadOnlyLabel && (
                    <ClayButton variant="mint" onClick={() => setQuickAddOpen((v) => !v)} className="px-3 text-xs">
                      <Plus className="h-4 w-4" />
                      Tambah Label
                    </ClayButton>
                  )}
                  <ClayButton
                    variant="dark"
                    onClick={() =>
                      void handleConfirmPrint(
                        `${paperTemplate === 'a4' ? 'Kertas A4' : 'Label 103'} (${
                          selectedPreviewIds.length > 0 ? selectedPreviewIds.length : previewItems.length
                        } stiker)`
                      )
                    }
                    disabled={previewItems.length === 0}
                    className="px-3 text-xs"
                  >
                    <Printer className="h-4 w-4" />
                    {selectedPreviewIds.length > 0
                      ? `Cetak Terpilih (${selectedPreviewIds.length})`
                      : `Cetak ${paperTemplate === 'a4' ? 'A4' : 'Label 103'} (${previewItems.length})`}
                  </ClayButton>
                </div>
              </div>

              {quickAddOpen && (
                <ClayCard padding="sm" className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <ClaySearchSelect
                      label="Tambah Cepat ke Pratinjau (Kode Barang)"
                      placeholder="Cari Kode Barang..."
                      value={quickAddMatId}
                      options={materialOptions}
                      onChange={setQuickAddMatId}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <ClayButton variant="primary" disabled={saving} onClick={() => void handleQuickAddPreview()} className="px-3 text-xs">
                      <Plus className="h-4 w-4" />
                      Tambahkan
                    </ClayButton>
                    <button
                      type="button"
                      onClick={() => setQuickAddOpen(false)}
                      aria-label="Tutup tambah cepat"
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5FBF8] text-[#0B5E3B]"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </ClayCard>
              )}

              {previewItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleSelectAllPreview}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3 py-1 font-extrabold text-[#0B5E3B] shadow-2xs"
                    >
                      {allPreviewSelected ? (
                        <CheckSquare aria-hidden="true" className="h-4 w-4 text-[#2E7D32]" />
                      ) : (
                        <Square aria-hidden="true" className="h-4 w-4" />
                      )}
                      {allPreviewSelected ? 'Batal Tandai' : 'Tandai Semua'}
                    </button>
                    {selectedPreviewIds.length > 0 && (
                      <>
                        <span className="rounded-full bg-[#0B5E3B] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                          {selectedPreviewIds.length} ditandai
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPreviewIds([])}
                          className="min-h-[44px] rounded-xl bg-white/80 px-3 py-1 text-[11px] font-bold text-[#4C6B5D]"
                        >
                          Reset
                        </button>
                      </>
                    )}
                  </div>

                  {selectedPreviewIds.length > 0 && (
                    <ClayButton
                      variant="danger"
                      onClick={() => void handleBulkDeleteSelected()}
                      className="px-3 text-xs"
                    >
                      <Trash2 className="h-4 w-4" />
                      Hapus Terpilih ({selectedPreviewIds.length})
                    </ClayButton>
                  )}
                </div>
              )}
            </div>

            {previewItems.length === 0 ? (
              <ClayCard padding="md" className="no-print text-center">
                <p className="text-xs font-bold text-[#4C6B5D]">
                  Belum ada stiker di pratinjau. Klik <strong>+ Tambah Label</strong> atau pilih Kode Barang di atas.
                </p>
              </ClayCard>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const itemsPerSheet = paperTemplate === 'a4' ? 21 : 12;
                  return Array.from({ length: Math.ceil(previewItems.length / itemsPerSheet) }, (_, sheetIdx) => {
                  const sheetItems = previewItems.slice(sheetIdx * itemsPerSheet, (sheetIdx + 1) * itemsPerSheet);
                  const sheetHasPrintable =
                    selectedPreviewIds.length === 0 ||
                    sheetItems.some((item) => selectedPreviewIds.includes(item.instanceId));

                  return (
                    <div
                      key={`sheet-${sheetIdx}`}
                      className={`label-103-sheet ${!sheetHasPrintable ? 'no-print' : ''}`}
                    >
                      {previewItems.length > itemsPerSheet && (
                        <p className="no-print mb-2 text-[11px] font-extrabold uppercase text-[#4C6B5D]">
                          Lembar {sheetIdx + 1} ({sheetItems.length} stiker)
                        </p>
                      )}
                      <div className={`label-103-grid ${paperTemplate === 'a4' ? 'paper-template-a4' : ''}`}>
                        {sheetItems.map((item) => {
                  const lbl = item.label;
                  const sl = storlocsById.get(lbl.storloc_id);
                  const pl = plantsByCode.get(lbl.plant_code);
                  const mat = materialsById.get(lbl.material_id);
                  const effectiveCatId = item.categoryId !== undefined ? item.categoryId : mat?.category_id;
                  const cat = effectiveCatId ? categoriesById.get(effectiveCatId) : undefined;
                  const slColor = sl?.color || '#0B5E3B';
                  const plColor = pl?.color || '#0B5E3B';
                  const catColor = cat?.color || '#0B5E3B';
                  const plTextColor = getContrastTextColor(plColor);
                  const slTextColor = getContrastTextColor(slColor);
                  const catTextColor = getContrastTextColor(catColor);
                  const checked = selectedPreviewIds.includes(item.instanceId);
                  const hideWhenPrinting = selectedPreviewIds.length > 0 && !checked;

                  return (
                    <div key={item.instanceId} className={`label-103-wrapper ${hideWhenPrinting ? 'no-print' : ''}`}>
                      {/* Toolbar Stiker: Tandai, +1 Salinan, & Hapus */}
                      <div className="no-print flex w-[63mm] items-center justify-between gap-1 rounded-xl bg-[#F5FBF8] px-1.5 py-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => togglePreviewSelection(item.instanceId)}
                          aria-label={`Tandai ${lbl.material_code}`}
                          aria-pressed={checked}
                          className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition-colors ${
                            checked ? 'bg-[#2E7D32] text-white' : 'bg-white text-[#0B5E3B] border border-[#A7D7C5]'
                          }`}
                        >
                          {checked ? <CheckSquare aria-hidden="true" className="h-3.5 w-3.5" /> : <Square aria-hidden="true" className="h-3.5 w-3.5" />}
                          Tandai
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicatePreview(item)}
                            aria-label={`Tambah salinan ${lbl.material_code}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-[#E8F6F0] px-2 py-1 font-extrabold text-[#0B5E3B]"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePreviewItem(item)}
                            aria-label={`Hapus ${lbl.material_code}`}
                            className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#FDECEC] text-[#C62828]"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Stiker Label 103 (63 x 31 mm landscape, 3 kolom x 4 baris) */}
                      <div
                        className={`label-103-card ${
                          checked ? 'ring-2 ring-[#2E7D32]' : ''
                        }`}
                        style={{ background: buildLabelFrameBackground(plColor, slColor, cat ? catColor : undefined) }}
                      >
                        <div className="label-103-rotated">
                          {/* Strip Aksen Warna Plant, StorLoc & Kategori agar langsung terlihat jelas */}
                          <div className="label-103-accent-bar" aria-hidden="true">
                            <span
                              style={{
                                width: cat ? '26%' : '32%',
                                backgroundColor: plColor,
                                boxShadow: `inset 0 0 0 999px ${plColor}`,
                              }}
                            />
                            <span
                              style={{
                                flex: 1,
                                backgroundColor: slColor,
                                boxShadow: `inset 0 0 0 999px ${slColor}`,
                              }}
                            />
                            {cat && (
                              <span
                                style={{
                                  width: '30%',
                                  backgroundColor: catColor,
                                  boxShadow: `inset 0 0 0 999px ${catColor}`,
                                }}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5 leading-tight text-black">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className="label-103-pill rounded px-1.5 py-[1.5px] font-mono text-[7px] font-black tracking-wide"
                                style={{
                                  backgroundColor: plColor,
                                  color: plTextColor,
                                  boxShadow: `inset 0 0 0 999px ${plColor}`,
                                  border: '1px solid rgba(17, 24, 39, 0.16)',
                                }}
                              >
                                {lbl.plant_code}
                              </span>
                              <span
                                className="label-103-pill truncate rounded px-1.5 py-[1.5px] font-mono text-[7px] font-black tracking-wide"
                                style={{
                                  backgroundColor: slColor,
                                  color: slTextColor,
                                  boxShadow: `inset 0 0 0 999px ${slColor}`,
                                  border: '1px solid rgba(17, 24, 39, 0.16)',
                                }}
                              >
                                {lbl.storloc_code}
                                {lbl.rack_code ? ` ${lbl.rack_code}` : ''}
                              </span>
                              {cat && (
                                <span
                                  className="label-103-pill max-w-full truncate rounded px-1.5 py-[1.5px] text-[7px] font-black tracking-wide"
                                  style={{
                                    backgroundColor: catColor,
                                    color: catTextColor,
                                    boxShadow: `inset 0 0 0 999px ${catColor}`,
                                    border: '1px solid rgba(17, 24, 39, 0.16)',
                                  }}
                                >
                                  {cat.name}
                                </span>
                              )}
                              <span className="max-w-full truncate text-[6.5px] font-bold text-[#1F2937]">
                                Op: {lbl.operator_name}
                              </span>
                            </div>
                            <p className="truncate font-mono text-[9.5px] font-extrabold text-black">
                              {lbl.material_code}
                            </p>
                            <p className="line-clamp-2 text-[8px] font-bold leading-[1.12] text-black">
                              {lbl.material_name}
                            </p>
                            <p className="truncate text-[7.5px] font-bold text-black">
                              Qty: <strong>{lbl.qty}</strong>
                              {lbl.requester_name ? ` • ${lbl.requester_name}` : ''}
                            </p>
                            {lbl.notes && (
                              <p
                                className={`break-words whitespace-normal leading-[1.12] text-[#1F2937] ${
                                  lbl.notes.length > 60
                                    ? 'text-[5px]'
                                    : lbl.notes.length > 35
                                      ? 'text-[5.5px]'
                                      : 'text-[6.5px]'
                                }`}
                              >
                                Ket: {lbl.notes}
                              </p>
                            )}
                          </div>
                          <div
                            className="label-103-qr rounded-md p-0.5"
                            style={{ border: `1.5px solid ${slColor}` }}
                          >
                            <QrImage value={lbl.qr_token} size={72} color="#111827" />
                            <span className="mt-0.5 font-mono text-[6.5px] font-extrabold leading-none text-[#111827]">
                              {lbl.qr_token.replace('INVORA:LBL:', '')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                        })}
                      </div>
                    </div>
                  );
                });
                })()}
              </div>
            )}
          </>
        )}

        {tab === 'rack-qr' && (
          <div className={`label-103-grid ${paperTemplate === 'a4' ? 'paper-template-a4' : ''}`}>
            {racks
              .filter((r) => selectedRackIds.includes(r.id))
              .map((r) => {
                const bwColor = '#111827';
                return (
                  <div key={r.id} className="label-103-card" style={{ background: bwColor }}>
                    <div className="label-103-rotated">
                      <div className="label-103-accent-bar" aria-hidden="true">
                        <span
                          style={{
                            flex: 1,
                            backgroundColor: bwColor,
                            boxShadow: `inset 0 0 0 999px ${bwColor}`,
                          }}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-mono text-sm font-extrabold text-black">{r.code}</p>
                        <p className="truncate text-[9px] font-bold text-black">Rak: {r.rack_name}</p>
                        <p className="text-[8px] text-[#1F2937]">{r.level}</p>
                      </div>
                      <div
                        className="label-103-qr rounded-md p-0.5"
                        style={{ border: `1.5px solid ${bwColor}` }}
                      >
                        <QrImage value={r.qr_code} size={74} color={bwColor} />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {tab === 'item-qr' && (
          <div className={`label-103-grid ${paperTemplate === 'a4' ? 'paper-template-a4' : ''}`}>
            {materials
              .filter((m) => selectedItemIds.includes(m.id))
              .map((m) => {
                const bwColor = '#111827';
                return (
                  <div
                    key={m.id}
                    className="label-103-card"
                    style={{ background: bwColor }}
                  >
                    <div className="label-103-rotated">
                      <div className="label-103-accent-bar" aria-hidden="true">
                        <span
                          style={{
                            flex: 1,
                            backgroundColor: bwColor,
                            boxShadow: `inset 0 0 0 999px ${bwColor}`,
                          }}
                        />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col justify-center space-y-0.5">
                        <p className="truncate font-mono text-sm font-extrabold text-black">{m.code}</p>
                      </div>
                      <div
                        className="label-103-qr rounded-md p-0.5"
                        style={{ border: `1.5px solid ${bwColor}` }}
                      >
                        <QrImage value={`INVORA:ITEM:${m.code}`} size={72} color={bwColor} />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
};
