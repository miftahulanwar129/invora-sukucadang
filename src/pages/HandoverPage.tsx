import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  LayoutGrid,
  Lock,
  Save,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayConfirmModal } from '../components/clay/ClayConfirmModal';
import { ClaySelect } from '../components/clay/ClayInput';
import { useInvora } from '../lib/store';
import { HANDOVER_STATUS_OPTIONS, type HandoverStatus } from '../types/invora';

interface HandoverRow {
  id: string;
  noBonan: string;
  createdAt: string;
  dateLabel: string;
  handoverDate: string | null;
  materialCode: string;
  materialName: string;
  qty: number;
  unit: string;
  receiverName: string;
  picName: string;
  departmentName: string;
  reason: string;
  storlocId: string;
  storlocCode: string;
  storlocColor: string;
  savedStatus: HandoverStatus;
  noSpk: string;
}

interface BonanGroup {
  noBonan: string;
  rows: HandoverRow[];
}

const isClosedStatus = (status: HandoverStatus): boolean =>
  status === '1' || status === '2' || status === '3' || status === '4';

const getTodayWib = (): string => new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const formatFullDateId = (ymd: string): string => {
  if (!ymd || ymd === 'Tanpa Tanggal') return 'Tanpa Tanggal';
  const dt = new Date(`${ymd}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const toArgbHex = (hex: string, fallback = '2E7D32'): string => {
  const clean = (hex || '').replace('#', '').trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return `FF${clean}`;
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return `FF${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
  }
  return `FF${fallback}`;
};

const groupRowsByBonan = (rows: HandoverRow[]): BonanGroup[] => {
  const map = new Map<string, HandoverRow[]>();
  for (const r of rows) {
    const arr = map.get(r.noBonan) ?? [];
    arr.push(r);
    map.set(r.noBonan, arr);
  }
  return Array.from(map.entries()).map(([noBonan, groupRows]) => ({ noBonan, rows: groupRows }));
};

export const HandoverPage: React.FC = () => {
  const {
    currentUser,
    pageAccess,
    bonans,
    materials,
    storlocs,
    saveHandoverStatuses,
    logoutToAuthScreen,
    notify,
    confirmAction,
  } = useInvora();

  // Halaman awal langsung ke OPEN
  const [subTab, setSubTab] = useState<'OPEN' | 'CLOSED'>('OPEN');
  const [selectedClosedDate, setSelectedClosedDate] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterStorloc, setFilterStorloc] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, HandoverStatus>>({});
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [handoverDateInput, setHandoverDateInput] = useState<string>(getTodayWib);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [tableScrolling, setTableScrolling] = useState(false);
  const tableScrollTimerRef = useRef<number | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'cards' : 'table'
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [bonanSort, setBonanSort] = useState<'newest' | 'oldest' | 'bonan-asc' | 'bonan-desc' | 'receiver-asc'>('newest');
  const [closedDateSort, setClosedDateSort] = useState<'date-desc' | 'date-asc' | 'count-desc' | 'count-asc'>('date-desc');
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!saveModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setSaveModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveModalOpen, saving]);

  const guardUnsavedNav = (action: () => void) => {
    if (pendingUpdates.length > 0) {
      setPendingNavAction(() => action);
      return;
    }
    action();
  };

  const handleTableScroll = () => {
    setTableScrolling(true);
    if (tableScrollTimerRef.current !== null) window.clearTimeout(tableScrollTimerRef.current);
    tableScrollTimerRef.current = window.setTimeout(() => setTableScrolling(false), 1100);
  };

  const materialsById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const storlocsById = useMemo(() => new Map(storlocs.map((s) => [s.id, s])), [storlocs]);

  const allRows = useMemo<HandoverRow[]>(() => {
    const rows: HandoverRow[] = [];
    const sortedBonans = [...bonans].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    for (const hdr of sortedBonans) {
      const dt = new Date(hdr.created_at);
      const dateLabel = Number.isNaN(dt.getTime())
        ? hdr.created_at.slice(0, 10)
        : dt.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
      for (const item of hdr.items ?? []) {
        const mat = materialsById.get(item.material_id);
        const sl = storlocsById.get(item.storloc_id);
        const rawStatus = (item.handover_status ?? 'BELUM CLOSE').toUpperCase() as HandoverStatus;
        const savedStatus: HandoverStatus = HANDOVER_STATUS_OPTIONS.includes(rawStatus)
          ? rawStatus
          : 'BELUM CLOSE';
        const fallbackDate = hdr.created_at.slice(0, 10);
        rows.push({
          id: item.id,
          noBonan: hdr.no_bonan,
          createdAt: hdr.created_at,
          dateLabel,
          handoverDate: isClosedStatus(savedStatus) ? item.handover_date || fallbackDate : null,
          materialCode: mat?.code ?? item.material_id,
          materialName: mat?.name ?? '-',
          qty: item.qty_out,
          unit: mat?.unit ?? 'PCS',
          receiverName: hdr.receiver_name || '-',
          picName: hdr.pic_name || '-',
          departmentName: hdr.department_name || '-',
          reason: hdr.reason || '-',
          storlocId: item.storloc_id,
          storlocCode: sl?.code ?? '-',
          storlocColor: sl?.color || '#2E7D32',
          savedStatus,
          noSpk: hdr.no_spk || '-',
        });
      }
    }
    return rows;
  }, [bonans, materialsById, storlocsById]);

  const openRowsAll = useMemo(() => allRows.filter((r) => !isClosedStatus(r.savedStatus)), [allRows]);
  const closedRowsAll = useMemo(() => allRows.filter((r) => isClosedStatus(r.savedStatus)), [allRows]);

  // Pengelompokan daftar Data Penyerahan di tab CLOSED berdasarkan Tanggal Dibuatnya Data Penyerahan
  const closedBatches = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        rows: HandoverRow[];
        bonanCount: number;
        storlocs: { code: string; color: string }[];
      }
    >();
    for (const r of closedRowsAll) {
      const key = r.handoverDate || r.createdAt.slice(0, 10) || 'Tanpa Tanggal';
      const cur = map.get(key) ?? { date: key, rows: [], bonanCount: 0, storlocs: [] };
      cur.rows.push(r);
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((entry) => {
        const bonanSet = new Set(entry.rows.map((r) => r.noBonan));
        const slMap = new Map<string, string>();
        for (const r of entry.rows) {
          if (!slMap.has(r.storlocCode)) slMap.set(r.storlocCode, r.storlocColor);
        }
        return {
          ...entry,
          bonanCount: bonanSet.size,
          storlocs: Array.from(slMap.entries()).map(([code, color]) => ({ code, color })),
        };
      })
      .sort((a, b) => {
        if (closedDateSort === 'date-asc') return a.date.localeCompare(b.date);
        if (closedDateSort === 'count-desc') return b.bonanCount - a.bonanCount || b.date.localeCompare(a.date);
        if (closedDateSort === 'count-asc') return a.bonanCount - b.bonanCount || b.date.localeCompare(a.date);
        return b.date.localeCompare(a.date);
      });
  }, [closedDateSort, closedRowsAll]);

  const activeSourceRows = useMemo(() => {
    if (subTab === 'OPEN') return openRowsAll;
    if (!selectedClosedDate) return [];
    return closedRowsAll.filter((r) => (r.handoverDate || r.createdAt.slice(0, 10) || 'Tanpa Tanggal') === selectedClosedDate);
  }, [closedRowsAll, openRowsAll, selectedClosedDate, subTab]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSourceRows.filter((row) => {
      if (filterStorloc !== 'all' && row.storlocId !== filterStorloc) return false;
      if (filterDate && !row.createdAt.startsWith(filterDate)) return false;
      if (!q) return true;
      return (
        row.materialCode.toLowerCase().includes(q) ||
        row.materialName.toLowerCase().includes(q) ||
        row.receiverName.toLowerCase().includes(q) ||
        row.picName.toLowerCase().includes(q) ||
        row.departmentName.toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        row.storlocCode.toLowerCase().includes(q) ||
        row.noSpk.toLowerCase().includes(q) ||
        row.noBonan.toLowerCase().includes(q)
      );
    });
  }, [activeSourceRows, filterDate, filterStorloc, search]);

  const groupedBonans = useMemo(() => {
    const groups = groupRowsByBonan(filteredRows);
    const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    return [...groups].sort((a, b) => {
      const firstA = a.rows[0];
      const firstB = b.rows[0];
      if (bonanSort === 'bonan-asc') return collator.compare(a.noBonan, b.noBonan);
      if (bonanSort === 'bonan-desc') return collator.compare(b.noBonan, a.noBonan);
      if (bonanSort === 'receiver-asc') {
        return collator.compare(firstA?.receiverName ?? '', firstB?.receiverName ?? '');
      }
      const timeA = firstA ? Date.parse(firstA.createdAt) || 0 : 0;
      const timeB = firstB ? Date.parse(firstB.createdAt) || 0 : 0;
      return bonanSort === 'oldest' ? timeA - timeB : timeB - timeA;
    });
  }, [bonanSort, filteredRows]);
  const totalPages = Math.max(1, Math.ceil(groupedBonans.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedBonans = useMemo(
    () => groupedBonans.slice((safePage - 1) * pageSize, safePage * pageSize),
    [groupedBonans, pageSize, safePage]
  );

  // Daftar perubahan draft status yang belum disimpan
  const pendingUpdates = useMemo(() => {
    const list: { id: string; status: HandoverStatus }[] = [];
    for (const row of allRows) {
      const draft = draftStatuses[row.id];
      if (draft && draft !== row.savedStatus) {
        list.push({ id: row.id, status: draft });
      }
    }
    return list;
  }, [allRows, draftStatuses]);

  const isReadOnly = pageAccess.handover === 'read';

  if (pageAccess.handover === 'none' || !currentUser) {
    return (
      <ClayCard padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#FFF5D9] text-[#7A4B00]">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0B5E3B]">Data Penyerahan Tidak Diizinkan</h2>
        <p className="text-xs text-[#4C6B5D]">Akun Anda tidak memiliki izin akses halaman Data Penyerahan.</p>
        <ClayButton variant="primary" fullWidth onClick={() => void logoutToAuthScreen()}>
          Masuk dengan NIK
        </ClayButton>
      </ClayCard>
    );
  }

  const executeSaveHandover = async (chosenDate: string | null) => {
    if (isReadOnly || pendingUpdates.length === 0) return;
    setSaving(true);
    const res = await saveHandoverStatuses(pendingUpdates, chosenDate);
    setSaving(false);
    setSaveModalOpen(false);

    if (!res.ok) {
      notify({
        type: 'error',
        title: 'Gagal Menyimpan',
        message: res.error || 'Gagal menyimpan Data Penyerahan.',
      });
      return;
    }

    const movedToClosed = pendingUpdates.filter((u) => isClosedStatus(u.status)).length;
    const movedToOpen = pendingUpdates.filter((u) => !isClosedStatus(u.status)).length;
    setDraftStatuses({});

    const summaryParts: string[] = [];
    if (movedToClosed > 0) summaryParts.push(`${movedToClosed} data masuk CLOSED (${chosenDate ?? getTodayWib()})`);
    if (movedToOpen > 0) summaryParts.push(`${movedToOpen} data kembali ke OPEN`);

    notify({
      type: 'success',
      title: 'Data Penyerahan Disimpan',
      message: summaryParts.length > 0 ? summaryParts.join(' • ') : `${pendingUpdates.length} status diperbarui.`,
      prominent: true,
    });
  };

  const handleClickSaveButton = () => {
    if (isReadOnly) return;
    if (pendingUpdates.length === 0) {
      notify({
        type: 'info',
        title: 'Tidak Ada Perubahan',
        message: 'Ubah status dokumen (1–4 atau BELUM CLOSE) terlebih dahulu sebelum menyimpan.',
      });
      return;
    }
    const hasClosingItems = pendingUpdates.some((u) => isClosedStatus(u.status));
    if (subTab === 'OPEN' && hasClosingItems) {
      setHandoverDateInput(getTodayWib());
      setSaveModalOpen(true);
    } else {
      void executeSaveHandover(selectedClosedDate);
    }
  };

  // Export Excel menggunakan ExcelJS agar warna StorLoc & auto-merge NO BONAN tetap terjaga!
  const handleExportExcel = async () => {
    if (groupedBonans.length === 0) {
      notify({
        type: 'warning',
        title: 'Data Kosong',
        message: `Tidak ada data penyerahan untuk diekspor.`,
      });
      return;
    }
    const ok = await confirmAction({
      title: 'Konfirmasi Export Excel Penyerahan',
      message: `Export ${groupedBonans.length} Bonan (${subTab}) ke file Excel (.xlsx)?`,
      confirmLabel: 'Ya, Export',
      danger: false,
    });
    if (!ok) return;
    setExporting(true);
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheetName =
        subTab === 'CLOSED' && selectedClosedDate
          ? `Closed_${selectedClosedDate}`.slice(0, 31)
          : `Data_Penyerahan_${subTab}`;
      const ws = workbook.addWorksheet(sheetName);

      const headers = [
        'NO',
        'TANGGAL',
        'NO BONAN',
        'KODE BARANG',
        'NAMA BARANG',
        'QTY',
        'PENERIMA',
        'PENANGGUNG JAWAB',
        'DEPARTEMEN',
        'KETERANGAN/ALASAN',
        'STORLOC',
        'STATUS',
        'NO SPK',
      ];

      ws.columns = [
        { width: 6 },
        { width: 14 },
        { width: 16 },
        { width: 18 },
        { width: 32 },
        { width: 12 },
        { width: 18 },
        { width: 20 },
        { width: 18 },
        { width: 28 },
        { width: 14 },
        { width: 16 },
        { width: 16 },
      ];

      const headerRow = ws.addRow(headers);
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5E3B' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF0B5E3B' } },
          left: { style: 'thin', color: { argb: 'FF0B5E3B' } },
          bottom: { style: 'thin', color: { argb: 'FF0B5E3B' } },
          right: { style: 'thin', color: { argb: 'FF0B5E3B' } },
        };
      });

      const thinBorder = {
        top: { style: 'thin' as const, color: { argb: 'FFA7D7C5' } },
        left: { style: 'thin' as const, color: { argb: 'FFA7D7C5' } },
        bottom: { style: 'thin' as const, color: { argb: 'FFA7D7C5' } },
        right: { style: 'thin' as const, color: { argb: 'FFA7D7C5' } },
      };

      // Kolom yang di-auto-merge ketika NO BONAN sama (1-based index):
      // 1=NO, 2=TANGGAL, 3=NO BONAN, 7=PENERIMA, 8=PENANGGUNG JAWAB, 9=DEPARTEMEN, 10=KETERANGAN/ALASAN, 13=NO SPK
      const mergeCols = [1, 2, 3, 7, 8, 9, 10, 13];

      groupedBonans.forEach((group, groupIdx) => {
        const startRowNum = ws.rowCount + 1;
        group.rows.forEach((r) => {
          const st = draftStatuses[r.id] ?? r.savedStatus;
          const xlRow = ws.addRow([
            groupIdx + 1,
            r.dateLabel,
            r.noBonan,
            r.materialCode,
            r.materialName,
            `${r.qty} ${r.unit}`,
            r.receiverName,
            r.picName,
            r.departmentName,
            r.reason,
            r.storlocCode,
            st,
            r.noSpk,
          ]);
          xlRow.height = 22;
          xlRow.eachCell((cell, colNumber) => {
            cell.border = thinBorder;
            cell.alignment = {
              vertical: 'middle',
              horizontal: colNumber === 1 || colNumber === 11 || colNumber === 12 ? 'center' : colNumber === 6 ? 'right' : 'left',
              wrapText: true,
            };
            cell.font = { size: 10, color: { argb: 'FF0F2E21' } };

            // Pertahankan warna StorLoc asli pada sel kolom STORLOC (kolom 11)!
            if (colNumber === 11) {
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: toArgbHex(r.storlocColor) },
              };
              cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
            }
          });
        });

        const endRowNum = ws.rowCount;
        if (endRowNum > startRowNum) {
          for (const colIdx of mergeCols) {
            ws.mergeCells(startRowNum, colIdx, endRowNum, colIdx);
          }
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = subTab === 'CLOSED' && selectedClosedDate ? `CLOSED_${selectedClosedDate}` : subTab;
      a.download = `Data_Penyerahan_${suffix}_${getTodayWib()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);

      notify({
        type: 'success',
        title: 'Excel Berhasil Diunduh',
        message: 'Warna StorLoc & auto-merge No Bonan tersimpan di file Excel.',
      });
    } catch {
      notify({ type: 'error', title: 'Gagal Ekspor', message: 'Gagal membuat file Excel.' });
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount = (filterStorloc !== 'all' ? 1 : 0) + (filterDate ? 1 : 0);
  const showTableView = subTab === 'OPEN' || Boolean(selectedClosedDate);

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <ClipboardCheck className="h-6 w-6 text-[#A7D7C5]" />
            Data Penyerahan
          </h1>
          <p className="text-xs text-[#D4EFE4]">
            Sumber otomatis dari Data Bonan • Auto-merge No Bonan sama • Export Excel mempertahankan warna StorLoc
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isReadOnly && (
            <span className="rounded-full bg-[#FFF5D9] px-3 py-1 text-xs font-extrabold text-[#7A4B00]">
              Mode Read Only
            </span>
          )}
          {showTableView && (
            <ClayButton
              variant="mint"
              onClick={() => void handleExportExcel()}
              disabled={exporting}
              className="px-3 text-xs"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Ekspor...' : 'Export Excel'}
            </ClayButton>
          )}
        </div>
      </ClayCard>

      {/* 2 Sub-Halaman: 1. OPEN (Default), 2. CLOSED */}
      <div className="grid grid-cols-2 gap-2.5">
        <ClayButton
          variant={subTab === 'OPEN' ? 'primary' : 'white'}
          onClick={() =>
            guardUnsavedNav(() => {
              setDraftStatuses({});
              setSubTab('OPEN');
              setSelectedClosedDate(null);
              setPage(1);
            })
          }
          className="text-xs sm:text-sm"
        >
          <Clock className="h-4 w-4" />
          1. OPEN ({openRowsAll.length})
        </ClayButton>
        <ClayButton
          variant={subTab === 'CLOSED' ? 'dark' : 'white'}
          onClick={() =>
            guardUnsavedNav(() => {
              setDraftStatuses({});
              setSubTab('CLOSED');
              setSelectedClosedDate(null);
              setPage(1);
            })
          }
          className="text-xs sm:text-sm"
        >
          <CheckCircle2 className="h-4 w-4" />
          2. CLOSED ({closedBatches.length} Tanggal • {closedRowsAll.length})
        </ClayButton>
      </div>

      {/* Daftar Data Penyerahan Berdasarkan Tanggal di Halaman CLOSED */}
      {subTab === 'CLOSED' && !selectedClosedDate && (
        <ClayCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                Daftar Data Penyerahan (CLOSED)
              </h2>
              <p className="text-[11px] text-[#4C6B5D]">
                Klik salah satu tanggal untuk membuka isi tabel Data Penyerahan pada tanggal tersebut
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Urutkan daftar tanggal penyerahan"
                value={closedDateSort}
                onChange={(e) => setClosedDateSort(e.target.value as typeof closedDateSort)}
                className="clay-input min-h-[44px] w-48 px-3 py-1.5 text-xs font-bold"
              >
                <option value="date-desc">Urut: Tanggal Terbaru</option>
                <option value="date-asc">Urut: Tanggal Terlama</option>
                <option value="count-desc">Urut: Bonan Terbanyak</option>
                <option value="count-asc">Urut: Bonan Paling Sedikit</option>
              </select>
              <span className="rounded-full bg-[#E8F6F0] px-3 py-1 text-xs font-extrabold text-[#0B5E3B]">
                {closedBatches.length} Dokumen
              </span>
            </div>
          </div>

          {closedBatches.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-extrabold text-[#0B5E3B]">Belum ada Data Penyerahan yang CLOSED</p>
              <p className="mt-1 text-xs text-[#4C6B5D]">
                Ubah status item di halaman OPEN menjadi 1–4 lalu klik Simpan Data Penyerahan dan pilih tanggalnya.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {closedBatches.map((batch) => (
                <button
                  key={batch.date}
                  type="button"
                  onClick={() => setSelectedClosedDate(batch.date)}
                  className="clay-card flex flex-col justify-between gap-3 p-4 text-left transition-transform active:scale-99"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5E3B] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-white">
                        <Calendar className="h-3 w-3" />
                        {batch.date}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0B5E3B]">{formatFullDateId(batch.date)}</h3>
                      <p className="text-xs font-semibold text-[#4C6B5D]">
                        {batch.bonanCount} No Bonan • {batch.rows.length} item barang
                      </p>
                    </div>
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]">
                      <ChevronRight aria-hidden="true" className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {batch.storlocs.map((sl) => (
                      <span
                        key={sl.code}
                        className="rounded-md px-2 py-0.5 font-mono text-[10px] font-black text-white shadow-2xs"
                        style={{ backgroundColor: sl.color }}
                      >
                        {sl.code}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </ClayCard>
      )}

      {/* Tampilan Tabel (untuk OPEN atau Detail Tanggal CLOSED yang dipilih) */}
      {showTableView && (
        <>
          {subTab === 'CLOSED' && selectedClosedDate && (
            <ClayCard variant="mint" padding="sm" className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ClayButton
                  variant="white"
                  onClick={() =>
                    guardUnsavedNav(() => {
                      setDraftStatuses({});
                      setSelectedClosedDate(null);
                      setPage(1);
                    })
                  }
                  className="min-h-[44px] px-3 py-1.5 text-xs"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Kembali ke Daftar
                </ClayButton>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#0B5E3B]/80">
                    Tanggal Data Penyerahan
                  </p>
                  <p className="text-sm font-extrabold text-[#0B5E3B]">
                    {formatFullDateId(selectedClosedDate)} ({selectedClosedDate})
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                {groupedBonans.length} Bonan • {filteredRows.length} item
              </span>
            </ClayCard>
          )}

          {/* Toolbar Pencarian, Filter, & Tombol Simpan Data Penyerahan */}
          <ClayCard padding="sm" className="space-y-3">
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B5E3B]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari No Bonan, kode barang, nama, penerima, PJ, departemen, No SPK..."
                    style={{ paddingLeft: '2.4rem' }}
                    className="clay-input min-h-[42px] py-2 text-xs"
                  />
                </div>

                <ClayButton
                  variant={filterOpen || activeFilterCount > 0 ? 'primary' : 'white'}
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-expanded={filterOpen}
                  className="px-3 text-xs"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filter
                  {activeFilterCount > 0 && (
                    <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
                      {activeFilterCount}
                    </span>
                  )}
                </ClayButton>

                {/* Switch Tampilan Tabel / Kartu Mobile */}
                <div className="inline-flex rounded-2xl bg-[#E8F6F0] p-1" role="group" aria-label="Mode tampilan">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${
                      viewMode === 'table' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    Tabel
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${
                      viewMode === 'cards' ? 'bg-[#0B5E3B] text-white' : 'text-[#0B5E3B]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Kartu
                  </button>
                </div>

                <select
                  aria-label="Urutkan data penyerahan"
                  value={bonanSort}
                  onChange={(e) => {
                    setBonanSort(e.target.value as typeof bonanSort);
                    setPage(1);
                  }}
                  className="clay-input min-h-[44px] w-48 px-2.5 py-1 text-xs font-bold"
                >
                  <option value="newest">Urut: Waktu Terbaru</option>
                  <option value="oldest">Urut: Waktu Terlama</option>
                  <option value="bonan-asc">Urut: No Bonan (A-Z)</option>
                  <option value="bonan-desc">Urut: No Bonan (Z-A)</option>
                  <option value="receiver-asc">Urut: Penerima (A-Z)</option>
                </select>

                <select
                  aria-label="Jumlah Bonan per halaman"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="clay-input min-h-[44px] w-28 px-2.5 py-1 text-xs font-bold"
                >
                  <option value={25}>25 / hal</option>
                  <option value={50}>50 / hal</option>
                  <option value={100}>100 / hal</option>
                </select>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStorloc('all');
                      setFilterDate('');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#FDECEC] px-3 text-xs font-bold text-[#8B1A1A]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
              </div>

              {!isReadOnly && (
                <div className="flex flex-wrap items-center gap-2">
                  {pendingUpdates.length > 0 && (
                    <span className="rounded-full bg-[#FFF5D9] px-3 py-1 text-xs font-extrabold text-[#7A4B00]">
                      {pendingUpdates.length} perubahan belum disimpan
                    </span>
                  )}
                  <ClayButton
                    variant="primary"
                    onClick={handleClickSaveButton}
                    disabled={saving || pendingUpdates.length === 0}
                    className="px-4 text-xs sm:text-sm"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Menyimpan...' : 'Simpan Data Penyerahan'}
                  </ClayButton>
                </div>
              )}
            </div>

            {filterOpen && (
              <div className="grid gap-2.5 rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3 sm:grid-cols-2">
                <ClaySelect
                  label="Filter StorLoc"
                  value={filterStorloc}
                  onChange={(e) => setFilterStorloc(e.target.value)}
                >
                  <option value="all">Semua StorLoc</option>
                  {storlocs.map((sl) => (
                    <option key={sl.id} value={sl.id}>
                      {sl.code} - {sl.name}
                    </option>
                  ))}
                </ClaySelect>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
                    Filter Tanggal Bonan
                  </label>
                  <input
                    type="date"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                    className="clay-input min-h-[44px] py-2 text-xs"
                  />
                </div>
              </div>
            )}
          </ClayCard>

          {/* Tabel / Kartu Data Penyerahan (13 Kolom Sticky + Auto Merge NO BONAN + Paginasi) */}
          <ClayCard padding="sm" className="overflow-hidden space-y-3">
            {pagedBonans.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-extrabold text-[#0B5E3B]">
                  Belum ada data penyerahan pada halaman ini
                </p>
                <p className="mt-1 text-xs text-[#4C6B5D]">
                  Data Bonan baru dengan status BELUM CLOSE akan muncul otomatis di halaman OPEN.
                </p>
              </div>
            ) : viewMode === 'cards' ? (
              <div className="space-y-3">
                {pagedBonans.map((group, gIdx) => {
                  const first = group.rows[0];
                  const rowNum = (safePage - 1) * pageSize + gIdx + 1;
                  return (
                    <div
                      key={group.noBonan}
                      className="rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A7D7C5]/40 pb-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-lg bg-[#0B5E3B] px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                            #{rowNum}
                          </span>
                          <span className="rounded-lg bg-[#E8F6F0] px-2 py-0.5 font-mono font-extrabold text-[#0B5E3B]">
                            {group.noBonan}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[#4C6B5D]">{first.dateLabel}</span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#0B5E3B]">
                          SPK: {first.noSpk}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#4C6B5D]">
                        <p>Penerima: <strong className="text-[#0B5E3B]">{first.receiverName}</strong></p>
                        <p>PJ: <strong className="text-[#0B5E3B]">{first.picName}</strong></p>
                        <p>Dept: <strong className="text-[#0B5E3B]">{first.departmentName}</strong></p>
                        <p className="truncate">Ket: <strong className="text-[#0B5E3B]">{first.reason}</strong></p>
                      </div>
                      <div className="space-y-2">
                        {group.rows.map((row) => {
                          const currentStatus = draftStatuses[row.id] ?? row.savedStatus;
                          const isDirty = currentStatus !== row.savedStatus;
                          return (
                            <div
                              key={row.id}
                              className={`flex flex-col gap-2 rounded-xl border border-[#A7D7C5]/50 p-2.5 sm:flex-row sm:items-center sm:justify-between ${
                                isDirty ? 'bg-[#FFF5D9]/70' : 'bg-white'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono font-extrabold text-[#0B5E3B]">{row.materialCode}</span>
                                  <span
                                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black text-white"
                                    style={{ backgroundColor: row.storlocColor }}
                                  >
                                    {row.storlocCode}
                                  </span>
                                  <span className="font-extrabold text-[#2E7D32]">
                                    {row.qty} {row.unit}
                                  </span>
                                </div>
                                <p className="truncate font-bold text-[#0B5E3B]">{row.materialName}</p>
                              </div>
                              <select
                                aria-label={`Status penyerahan ${row.materialCode} ${row.noBonan}`}
                                disabled={isReadOnly}
                                value={currentStatus}
                                onChange={(e) => {
                                  const nextVal = e.target.value as HandoverStatus;
                                  setDraftStatuses((prev) => ({ ...prev, [row.id]: nextVal }));
                                }}
                                className={`clay-input min-h-[44px] sm:w-36 px-2.5 py-1 text-xs font-extrabold ${
                                  isClosedStatus(currentStatus) ? 'border-[#2E7D32]' : 'border-[#B45309]'
                                } ${isReadOnly ? 'cursor-not-allowed opacity-70' : ''}`}
                              >
                                {HANDOVER_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                onScroll={handleTableScroll}
                className={`auto-fade-scroll max-h-[65vh] overflow-auto pb-1 ${tableScrolling ? 'is-scrolling' : ''}`}
              >
                <table className="w-full min-w-[1220px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-20">
                    <tr className="border-b-2 border-[#A7D7C5]/70 bg-[#E8F6F0] text-[11px] font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                      <th className="sticky left-0 z-30 bg-[#E8F6F0] px-2.5 py-3 text-center">NO</th>
                      <th className="px-2.5 py-3">TANGGAL</th>
                      <th className="sticky left-[44px] z-30 bg-[#E8F6F0] px-2.5 py-3">NO BONAN</th>
                      <th className="px-2.5 py-3">KODE BARANG</th>
                      <th className="px-2.5 py-3">NAMA BARANG</th>
                      <th className="px-2.5 py-3 text-right">QTY</th>
                      <th className="px-2.5 py-3">PENERIMA</th>
                      <th className="px-2.5 py-3">PENANGGUNG JAWAB</th>
                      <th className="px-2.5 py-3">DEPARTEMEN</th>
                      <th className="px-2.5 py-3">KETERANGAN/ALASAN</th>
                      <th className="px-2.5 py-3">STORLOC</th>
                      <th className="px-2.5 py-3">STATUS</th>
                      <th className="px-2.5 py-3">NO SPK</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A7D7C5]/45">
                    {pagedBonans.map((group, groupIdx) => {
                      const span = group.rows.length;
                      const absIndex = (safePage - 1) * pageSize + groupIdx + 1;
                      return group.rows.map((row, rowIdx) => {
                        const isFirst = rowIdx === 0;
                        const currentStatus = draftStatuses[row.id] ?? row.savedStatus;
                        const isDirty = currentStatus !== row.savedStatus;
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors ${
                              isDirty ? 'bg-[#FFF5D9]/70' : 'hover:bg-[#F5FBF8]'
                            }`}
                          >
                            {isFirst && (
                              <>
                                <td
                                  rowSpan={span}
                                  className="sticky left-0 z-10 border-r border-[#A7D7C5]/35 bg-white px-2.5 py-2.5 text-center align-middle font-mono font-extrabold text-[#4C6B5D]"
                                >
                                  {absIndex}
                                </td>
                                <td
                                  rowSpan={span}
                                  className="whitespace-nowrap border-r border-[#A7D7C5]/35 px-2.5 py-2.5 align-middle font-mono text-[11px] font-bold text-[#0B5E3B]"
                                >
                                  {row.dateLabel}
                                </td>
                                <td
                                  rowSpan={span}
                                  className="sticky left-[44px] z-10 whitespace-nowrap border-r border-[#A7D7C5]/35 bg-white px-2.5 py-2.5 align-middle font-mono text-xs font-extrabold text-[#0B5E3B]"
                                >
                                  <span className="rounded-lg bg-[#E8F6F0] px-2 py-0.5">{row.noBonan}</span>
                                </td>
                              </>
                            )}

                            <td className="whitespace-nowrap px-2.5 py-2.5 font-mono font-extrabold text-[#0B5E3B]">
                              {row.materialCode}
                            </td>
                            <td className="max-w-[200px] px-2.5 py-2.5 font-bold text-[#0B5E3B]">
                              {row.materialName}
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-extrabold text-[#2E7D32]">
                              {row.qty} <span className="text-[10px] font-bold text-[#4C6B5D]">{row.unit}</span>
                            </td>

                            {isFirst && (
                              <>
                                <td
                                  rowSpan={span}
                                  className="border-l border-[#A7D7C5]/35 px-2.5 py-2.5 align-middle font-semibold text-[#0B5E3B]"
                                >
                                  {row.receiverName}
                                </td>
                                <td
                                  rowSpan={span}
                                  className="px-2.5 py-2.5 align-middle font-semibold text-[#0B5E3B]"
                                >
                                  {row.picName}
                                </td>
                                <td
                                  rowSpan={span}
                                  className="px-2.5 py-2.5 align-middle font-semibold text-[#0B5E3B]"
                                >
                                  {row.departmentName}
                                </td>
                                <td
                                  rowSpan={span}
                                  className="max-w-[200px] border-r border-[#A7D7C5]/35 px-2.5 py-2.5 align-middle text-[#4C6B5D]"
                                >
                                  {row.reason}
                                </td>
                              </>
                            )}

                            <td className="whitespace-nowrap px-2.5 py-2.5">
                              <span
                                className="inline-block rounded-md px-2 py-0.5 font-mono text-[10px] font-black text-white shadow-2xs"
                                style={{ backgroundColor: row.storlocColor }}
                              >
                                {row.storlocCode}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2.5">
                              <select
                                aria-label={`Status penyerahan ${row.materialCode} ${row.noBonan}`}
                                disabled={isReadOnly}
                                value={currentStatus}
                                onChange={(e) => {
                                  const nextVal = e.target.value as HandoverStatus;
                                  setDraftStatuses((prev) => ({
                                    ...prev,
                                    [row.id]: nextVal,
                                  }));
                                }}
                                className={`clay-input min-h-[44px] min-w-[132px] px-2.5 py-1 text-xs font-extrabold ${
                                  isClosedStatus(currentStatus) ? 'border-[#2E7D32]' : 'border-[#B45309]'
                                } ${isReadOnly ? 'cursor-not-allowed opacity-70' : ''}`}
                              >
                                {HANDOVER_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {isFirst && (
                              <td
                                rowSpan={span}
                                className="whitespace-nowrap border-l border-[#A7D7C5]/35 px-2.5 py-2.5 align-middle font-mono font-bold text-[#0B5E3B]"
                              >
                                {row.noSpk}
                              </td>
                            )}
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-[#A7D7C5]/40 pt-3 text-xs">
                <ClayButton
                  variant="white"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[44px] px-3 py-1 text-xs"
                >
                  Sebelumnya
                </ClayButton>
                <span className="font-bold text-[#4C6B5D]">
                  Halaman {safePage} / {totalPages} ({groupedBonans.length} Bonan)
                </span>
                <ClayButton
                  variant="white"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[44px] px-3 py-1 text-xs"
                >
                  Berikutnya
                </ClayButton>
              </div>
            )}
          </ClayCard>
        </>
      )}

      {/* Modal Konfirmasi Perubahan Status Belum Disimpan */}
      <ClayConfirmModal
        open={Boolean(pendingNavAction)}
        title="Perubahan Belum Disimpan"
        message={`Ada ${pendingUpdates.length} perubahan status penyerahan yang belum disimpan. Jika berpindah sekarang, perubahan tersebut akan dibatalkan.`}
        confirmLabel="Pindah Tanpa Simpan"
        cancelLabel="Tetap di Halaman"
        danger={false}
        onCancel={() => setPendingNavAction(null)}
        onConfirm={() => {
          const fn = pendingNavAction;
          setPendingNavAction(null);
          fn?.();
        }}
      />

      {/* Modal Input Tanggal Dibuatnya Data Penyerahan saat Simpan dari OPEN */}
      {saveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#072E1E]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="handover-date-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setSaveModalOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !saving) setSaveModalOpen(false);
          }}
        >
          <ClayCard className="w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]">
                  <Calendar aria-hidden="true" className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="handover-date-modal-title" className="text-base font-extrabold text-[#0B5E3B]">
                    Tanggal Data Penyerahan
                  </h3>
                  <p className="text-[11px] text-[#4C6B5D]">
                    Data berstatus 1-4 akan dikelompokkan ke halaman CLOSED sesuai tanggal ini
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                aria-label="Tutup modal tanggal"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="handover-created-date"
                className="block text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]"
              >
                Tanggal Dibuatnya Data Penyerahan
              </label>
              <input
                id="handover-created-date"
                type="date"
                value={handoverDateInput}
                onChange={(e) => setHandoverDateInput(e.target.value)}
                className="clay-input text-sm font-bold"
              />
              <p className="text-[11px] text-[#4C6B5D]">
                Akan menyimpan <strong className="text-[#0B5E3B]">{pendingUpdates.length}</strong> perubahan status
                ({pendingUpdates.filter((u) => isClosedStatus(u.status)).length} masuk CLOSED pada{' '}
                <strong className="text-[#0B5E3B]">{formatFullDateId(handoverDateInput)}</strong>).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ClayButton variant="white" disabled={saving} onClick={() => setSaveModalOpen(false)}>
                Batal
              </ClayButton>
              <ClayButton
                variant="primary"
                disabled={saving || !handoverDateInput}
                onClick={() => void executeSaveHandover(handoverDateInput)}
              >
                <Save className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan & Close'}
              </ClayButton>
            </div>
          </ClayCard>
        </div>
      )}
    </div>
  );
};
