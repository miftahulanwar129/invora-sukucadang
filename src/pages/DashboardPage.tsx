import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Briefcase,
  ClipboardCheck,
  ClipboardList,
  Cloud,
  CloudOff,
  Database,
  Download,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sun,
  Tag,
  UserCircle2,
  X,
} from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { StatusBadge } from '../components/clay/ClayChip';
import { ClaySelect } from '../components/clay/ClayInput';
import { useInvora } from '../lib/store';
import type { TxType } from '../types/invora';

interface DashboardPageProps {
  onOpenMaterial: (materialId: string) => void;
  onGoTransaction: (txType: Exclude<TxType, 'UNDO'>) => void;
  onGoHandover: () => void;
  onGoLabels: () => void;
  onGoBinLoc: () => void;
  onGoDatabase: () => void;
  onGoProfile: () => void;
}

const TX_LABEL: Record<TxType, string> = {
  IN: 'Goods Receipt',
  OUT: 'Bonan',
  MUTATION: 'Mutasi',
  RETURN: 'Return',
  ADJUST: 'Adjust',
  UNDO: 'Undo',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenMaterial,
  onGoTransaction,
  onGoHandover,
  onGoLabels,
  onGoBinLoc,
  onGoDatabase,
  onGoProfile,
}) => {
  const {
    role,
    currentUser,
    permissions,
    pageAccess,
    isOnline,
    isSyncing,
    pendingSyncCount,
    backendMode,
    materials,
    racks,
    storlocs,
    stocks,
    transactions,
    lowStockAlerts,
    overstockAlerts,
    theme,
    toggleTheme,
    syncNow,
    undoTransaction,
    logoutToAuthScreen,
    notify,
    confirmAction,
  } = useInvora();

  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notifOpen]);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [rangePreset, setRangePreset] = useState<'all' | '7d' | '14d' | '30d'>('all');
  const [exporting, setExporting] = useState(false);

  const activeMaterialIds = useMemo(() => new Set(materials.map((m) => m.id)), [materials]);
  const activeRackIds = useMemo(() => new Set(racks.map((r) => r.id)), [racks]);
  const activeStorlocIds = useMemo(() => new Set(storlocs.map((s) => s.id)), [storlocs]);
  const totalUnit = useMemo(
    () =>
      stocks.reduce(
        (sum, s) =>
          activeMaterialIds.has(s.material_id) &&
          activeRackIds.has(s.rack_id) &&
          activeStorlocIds.has(s.storloc_id)
            ? sum + s.qty
            : sum,
        0
      ),
    [stocks, activeMaterialIds, activeRackIds, activeStorlocIds]
  );
  const habisCount = lowStockAlerts.filter((a) => a.status === 'habis').length;
  const menipisCount = lowStockAlerts.filter((a) => a.status === 'menipis').length;
  const totalAlertCount = lowStockAlerts.length + overstockAlerts.length;

  const sortedTransactions = useMemo(
    () => [...transactions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [transactions]
  );

  const outTransactions = useMemo(
    () => sortedTransactions.filter((tx) => tx.tx_type === 'OUT' && tx.is_undone !== 1),
    [sortedTransactions]
  );

  const monthNamesId = useMemo(
    () => ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
    []
  );

  const formatMonthKey = (ym: string) => {
    const [y, m] = ym.split('-');
    const idx = Number.parseInt(m ?? '1', 10) - 1;
    return `${monthNamesId[idx] ?? m} ${y}`;
  };

  const monthlyUsage = useMemo(() => {
    const map = new Map<string, { ym: string; label: string; totalQty: number; txCount: number }>();
    for (const tx of outTransactions) {
      const ym = tx.created_at.slice(0, 7);
      if (!ym) continue;
      const cur = map.get(ym) ?? { ym, label: formatMonthKey(ym), totalQty: 0, txCount: 0 };
      cur.totalQty += tx.qty;
      cur.txCount += 1;
      map.set(ym, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.ym.localeCompare(b.ym));
  }, [outTransactions]);

  const filteredOutTransactions = useMemo(() => {
    if (rangePreset !== 'all') {
      const days = rangePreset === '7d' ? 7 : rangePreset === '14d' ? 14 : 30;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      return outTransactions.filter((tx) => {
        const ts = Date.parse(tx.created_at);
        return Number.isFinite(ts) && ts >= cutoff;
      });
    }
    if (selectedMonth !== 'all') {
      return outTransactions.filter((tx) => tx.created_at.startsWith(selectedMonth));
    }
    return outTransactions;
  }, [outTransactions, rangePreset, selectedMonth]);

  const activeRangeLabel = useMemo(() => {
    if (rangePreset === '7d') return '7 Hari Terakhir';
    if (rangePreset === '14d') return '14 Hari Terakhir';
    if (rangePreset === '30d') return '30 Hari Terakhir';
    if (selectedMonth !== 'all') return formatMonthKey(selectedMonth);
    return 'Semua Waktu';
  }, [rangePreset, selectedMonth]);

  const deptUsage = useMemo(() => {
    const map = new Map<string, { dept: string; totalQty: number; txCount: number }>();
    for (const tx of filteredOutTransactions) {
      const dept = (tx.department_name ?? '').trim() || 'Tanpa Departement';
      const cur = map.get(dept) ?? { dept, totalQty: 0, txCount: 0 };
      cur.totalQty += tx.qty;
      cur.txCount += 1;
      map.set(dept, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
  }, [filteredOutTransactions]);

  const maxMonthlyQty = Math.max(1, ...monthlyUsage.map((m) => m.totalQty));
  const totalDeptQty = deptUsage.reduce((sum, d) => sum + d.totalQty, 0);

  const handleExportUsageExcel = async () => {
    if (filteredOutTransactions.length === 0) {
      notify({
        type: 'warning',
        title: 'Tidak Ada Data',
        message: `Belum ada data pemakaian pada periode ${activeRangeLabel}.`,
      });
      return;
    }
    const ok = await confirmAction({
      title: 'Konfirmasi Export Excel',
      message: `Export data pemakaian periode ${activeRangeLabel} (${filteredOutTransactions.length} transaksi) ke file Excel?`,
      confirmLabel: 'Ya, Export',
      danger: false,
    });
    if (!ok) return;
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const deptRows = deptUsage.map((d) => ({
        Departement: d.dept,
        'Total Qty': d.totalQty,
        'Jumlah Transaksi': d.txCount,
        'Persentase (%)': totalDeptQty > 0 ? Math.round((d.totalQty / totalDeptQty) * 100) : 0,
      }));
      const detailRows = filteredOutTransactions.map((tx) => {
        const mat = materials.find((m) => m.id === tx.material_id);
        return {
          Tanggal: new Date(tx.created_at).toLocaleString('id-ID'),
          'No Bonan': tx.no_bonan ?? '-',
          'No Mesin': tx.no_mesin ?? '-',
          'No SPK': tx.no_spk ?? '-',
          Departement: tx.department_name ?? '-',
          'Kode Barang': mat?.code ?? tx.material_id,
          'Nama Barang': mat?.name ?? '-',
          Qty: tx.qty,
          Satuan: mat?.unit ?? '-',
          Operator: tx.operator_name,
        };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(deptRows), 'Rekap Departement');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Detail Pemakaian');
      const safeLabel = activeRangeLabel.replace(/[^a-zA-Z0-9]+/g, '_');
      XLSX.writeFile(wb, `Laporan_Pemakaian_${safeLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      notify({
        type: 'success',
        title: 'Laporan Diekspor',
        message: `Excel pemakaian (${activeRangeLabel}) berhasil diunduh.`,
      });
    } catch {
      notify({ type: 'error', title: 'Gagal Ekspor', message: 'Gagal membuat file Excel laporan.' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white keep-light p-1.5 shadow-sm">
              <img
                src="/mayora-logo.png"
                alt="Logo Mayora"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#A7D7C5]">
                Dellifood Sentosa Corpindo
              </p>
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white">INVORA</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition-transform active:scale-95"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5 text-[#FFD180]" /> : <Moon className="h-5 w-5" />}
            </button>
            {pageAccess.profile !== 'none' && (
              <button
                type="button"
                onClick={onGoProfile}
                aria-label="Halaman Profil"
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition-transform active:scale-95"
              >
                <UserCircle2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Konfirmasi Sinkronisasi',
                  message: 'Sinkronkan ulang data gudang dari Cloudflare D1 sekarang?',
                  confirmLabel: 'Ya, Sinkronkan',
                  danger: false,
                });
                if (!ok) return;
                await syncNow();
                notify({ type: 'success', title: 'Sinkronisasi Selesai', message: 'Data gudang berhasil disinkronkan.' });
              }}
              aria-label="Sinkronisasi data"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition-transform active:scale-95"
            >
              <RefreshCw className={`h-5 w-5 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notifikasi stok minimum dan overstock"
              className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition-transform active:scale-95"
            >
              <Bell className="h-5 w-5" />
              {totalAlertCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-extrabold text-white">
                  {totalAlertCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-bold text-white">
            {isOnline && backendMode === 'cloudflare-d1' ? (
              <Cloud className="h-3.5 w-3.5 text-[#A7D7C5]" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-[#FFF5D9]" />
            )}
            {backendMode === 'cloudflare-d1' ? 'D1 Online' : 'Cache Lokal'}
            {pendingSyncCount > 0 ? ` (${pendingSyncCount} antrean)` : ''}
          </span>

          {currentUser ? (
            <button
              type="button"
              onClick={onGoProfile}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#A7D7C5] px-3 py-1 font-extrabold text-[#0B5E3B]"
            >
              <UserCircle2 className="h-3.5 w-3.5" />
              {currentUser.name} ({currentUser.role.toUpperCase()})
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5D9] px-3 py-1 font-extrabold text-[#7A4B00]">
              <Lock className="h-3.5 w-3.5" />
              Mode Guest (Ringkas)
            </span>
          )}
        </div>
      </ClayCard>

      {role === 'guest' && (
        <ClayCard variant="warn" padding="sm" className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold">Anda berada di Mode Guest (Ringkas)</p>
            <p className="text-[11px]">Masuk dengan NIK untuk transaksi, riwayat, label QR, & Database.</p>
          </div>
          <ClayButton variant="dark" onClick={() => void logoutToAuthScreen()} className="shrink-0 px-3 text-xs">
            Masuk NIK
          </ClayButton>
        </ClayCard>
      )}

      {/* Ringkasan Stok: Total Stok sebagai fokus utama, diikuti status peringatan */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
        <ClayCard variant="mint" padding="sm" className="col-span-2 space-y-1 sm:col-span-5">
          <p className="text-[11px] font-bold uppercase text-[#0B5E3B]">Total Stok Tersedia</p>
          <p className="text-3xl font-extrabold text-[#0B5E3B]">{totalUnit}</p>
          <p className="text-[11px] font-semibold text-[#0B5E3B]/85">{materials.length} jenis SKU sparepart di seluruh jalur</p>
        </ClayCard>
        <ClayCard padding="sm" className="space-y-1 sm:col-span-2">
          <p className="text-[11px] font-bold uppercase text-[#4C6B5D]">Total SKU</p>
          <p className="text-2xl font-extrabold text-[#0B5E3B]">{materials.length}</p>
          <p className="text-[11px] text-[#4C6B5D]">Master aktif</p>
        </ClayCard>
        <ClayCard variant="warn" padding="sm" className="space-y-1 sm:col-span-2">
          <p className="text-[11px] font-bold uppercase">Menipis</p>
          <p className="text-2xl font-extrabold">{menipisCount}</p>
          <p className="text-[11px]">Perlu reorder</p>
        </ClayCard>
        <ClayCard variant="danger" padding="sm" className="col-span-2 space-y-1 sm:col-span-3">
          <p className="text-[11px] font-bold uppercase">Stok Habis</p>
          <p className="text-2xl font-extrabold">{habisCount}</p>
          <p className="text-[11px]">Saldo Qty = 0</p>
        </ClayCard>
      </div>

      {/* Aksi Cepat Gudang */}
      {(pageAccess.transactions === 'full' ||
        pageAccess.handover !== 'none' ||
        pageAccess.labels !== 'none' ||
        pageAccess.database !== 'none') && (
        <ClayCard className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">Aksi Cepat Gudang</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {pageAccess.transactions === 'full' && (
              <>
                <ClayButton variant="primary" onClick={() => onGoTransaction('IN')}>
                  <Plus className="h-4 w-4" />
                  Goods Receipt
                </ClayButton>
                <ClayButton variant="dark" onClick={() => onGoTransaction('OUT')}>
                  <ClipboardList className="h-4 w-4" />
                  Bonan
                </ClayButton>
                <ClayButton variant="mint" onClick={() => onGoTransaction('MUTATION')}>
                  <ArrowLeftRight className="h-4 w-4" />
                  Mutasi
                </ClayButton>
                <ClayButton variant="white" onClick={() => onGoTransaction('RETURN')}>
                  <RotateCcw className="h-4 w-4" />
                  Return
                </ClayButton>
              </>
            )}
            {pageAccess.handover !== 'none' && (
              <ClayButton variant="mint" onClick={onGoHandover}>
                <ClipboardCheck className="h-4 w-4" />
                Data Penyerahan
              </ClayButton>
            )}
            {pageAccess.labels !== 'none' && (
              <ClayButton variant="white" onClick={onGoLabels}>
                <Tag className="h-4 w-4" />
                Label QR
              </ClayButton>
            )}
            {pageAccess.database !== 'none' && (
              <ClayButton variant="white" onClick={onGoDatabase}>
                <Database className="h-4 w-4" />
                Database
              </ClayButton>
            )}
          </div>
        </ClayCard>
      )}

      {/* Dashboard Pemakaian Bulanan & Departement */}
      <ClayCard className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <BarChart3 className="h-4 w-4 text-[#2E7D32]" />
              Pemakaian Bulanan & Departement
            </h2>
            <p className="text-[11px] text-[#4C6B5D]">
              Rekap pengeluaran sparepart (Bonan) • Periode aktif: <strong className="text-[#0B5E3B]">{activeRangeLabel}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-[#E8F6F0] p-1" role="group" aria-label="Filter rentang hari">
              {(
                [
                  { id: '7d', label: '7 Hari' },
                  { id: '14d', label: '14 Hari' },
                  { id: '30d', label: '30 Hari' },
                  { id: 'all', label: 'Semua' },
                ] as const
              ).map((preset) => {
                const active = rangePreset === preset.id && (preset.id !== 'all' || selectedMonth === 'all');
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setRangePreset(preset.id);
                      setSelectedMonth('all');
                    }}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition-all ${
                      active ? 'bg-[#0B5E3B] text-white shadow-xs' : 'text-[#0B5E3B] hover:bg-white/70'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="w-full sm:w-44">
              <ClaySelect
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setRangePreset('all');
                }}
                aria-label="Filter bulan pemakaian"
              >
                <option value="all">Semua Bulan</option>
                {[...monthlyUsage].reverse().map((m) => (
                  <option key={m.ym} value={m.ym}>
                    {m.label} ({m.totalQty} unit)
                  </option>
                ))}
              </ClaySelect>
            </div>
            <ClayButton
              variant="mint"
              onClick={() => void handleExportUsageExcel()}
              disabled={exporting}
              className="px-3 text-xs"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Ekspor...' : 'Export Excel'}
            </ClayButton>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Pemakaian Bulanan */}
          <div className="space-y-2.5 rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-[#0B5E3B]">Pemakaian Bulanan</span>
              <span className="font-bold text-[#2E7D32]">
                {monthlyUsage.reduce((s, m) => s + m.totalQty, 0)} unit total
              </span>
            </div>
            {monthlyUsage.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#4C6B5D]">Belum ada transaksi pengeluaran (Bonan).</p>
            ) : (
              <div className="space-y-2">
                {monthlyUsage.map((m) => {
                  const pct = Math.max(8, Math.round((m.totalQty / maxMonthlyQty) * 100));
                  const isActiveMonth = selectedMonth === m.ym;
                  return (
                    <button
                      key={m.ym}
                      type="button"
                      onClick={() => {
                        setRangePreset('all');
                        setSelectedMonth((cur) => (cur === m.ym ? 'all' : m.ym));
                      }}
                      className={`block w-full rounded-xl p-2 text-left transition-colors ${
                        isActiveMonth ? 'bg-[#E8F6F0] ring-1 ring-[#2E7D32]' : 'bg-white'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[#0B5E3B]">{m.label}</span>
                        <span className="font-bold text-[#4C6B5D]">
                          <strong className="text-[#2E7D32]">{m.totalQty}</strong> unit • {m.txCount} tx
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8F6F0]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2E7D32] to-[#0B5E3B]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pemakaian per Departement */}
          <div className="space-y-2.5 rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-extrabold text-[#0B5E3B]">
                <Briefcase className="h-3.5 w-3.5 text-[#2E7D32]" />
                Pemakaian per Departement ({activeRangeLabel})
              </span>
              <span className="font-bold text-[#2E7D32]">{totalDeptQty} unit</span>
            </div>
            {deptUsage.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#4C6B5D]">Belum ada pemakaian pada periode {activeRangeLabel}.</p>
            ) : (
              <div className="space-y-2">
                {deptUsage.map((d) => {
                  const pct = totalDeptQty > 0 ? Math.round((d.totalQty / totalDeptQty) * 100) : 0;
                  return (
                    <div key={d.dept} className="rounded-xl bg-white p-2">
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="truncate font-extrabold text-[#0B5E3B]">{d.dept}</span>
                        <span className="shrink-0 font-bold text-[#4C6B5D]">
                          <strong className="text-[#0B5E3B]">{d.totalQty}</strong> unit ({pct}%) • {d.txCount} tx
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8F6F0]">
                        <div
                          className="h-full rounded-full bg-[#2E7D32]"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </ClayCard>

      {/* Grid 2 Kolom di Tablet/Desktop untuk Peringatan Stok & Riwayat */}
      <div className={`grid gap-4 ${permissions.canViewFullHistory ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        <ClayCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <AlertTriangle aria-hidden="true" className="h-4 w-4 text-[#9A5200]" />
              Peringatan Stok Minimum
            </h2>
            <button type="button" onClick={onGoBinLoc} className="text-xs font-extrabold text-[#2E7D32]">
              Lihat Semua
            </button>
          </div>

          {lowStockAlerts.length === 0 ? (
            <p className="text-xs font-semibold text-[#4C6B5D]">
              Tidak ada peringatan stok minimum (peringatan hanya muncul untuk barang yang Stok Minimum-nya diisi).
            </p>
          ) : (
            <div className="space-y-2">
              {lowStockAlerts.slice(0, 5).map(({ material, totalQty, status }) => (
                <button
                  key={material.id}
                  type="button"
                  onClick={() => onOpenMaterial(material.id)}
                  className={`flex w-full items-center justify-between gap-3 p-3 text-left transition-transform active:scale-99 ${
                    status === 'habis' ? 'clay-card-danger' : 'clay-card-warn'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-extrabold">{material.code}</p>
                    <p className="truncate text-sm font-bold">{material.name}</p>
                    <p className="text-[11px] opacity-85">
                      {material.min_stock !== null && material.min_stock !== undefined
                        ? `Min stok: ${material.min_stock} ${material.unit}`
                        : `Stok kosong (0 ${material.unit})`}
                      {material.max_stock !== null && material.max_stock !== undefined
                        ? ` • Max: ${material.max_stock} ${material.unit}`
                        : ''}
                    </p>
                  </div>
                  <StatusBadge status={status} qty={totalQty} unit={material.unit} />
                </button>
              ))}
            </div>
          )}
        </ClayCard>

        {/* Riwayat Transaksi hanya tampil untuk Operator, Admin, Pengawas (Guest tidak lihat riwayat) */}
        {permissions.canViewFullHistory && (
          <ClayCard className="space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              Riwayat Transaksi Terbaru
            </h2>
            {sortedTransactions.length === 0 ? (
              <p className="text-xs text-[#4C6B5D]">Belum ada transaksi tercatat.</p>
            ) : (
              <div className="space-y-2.5">
                {sortedTransactions.slice(0, 6).map((tx) => {
                  const mat = materials.find((m) => m.id === tx.material_id);
                  const canUndo = permissions.canUndo && tx.tx_type !== 'UNDO' && tx.is_undone !== 1;
                  return (
                    <div
                      key={tx.id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-[#A7D7C5]/55 bg-[#F5FBF8] p-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              tx.tx_type === 'OUT'
                                ? 'bg-[#FFF5D9] text-[#7A4B00]'
                                : tx.tx_type === 'UNDO'
                                  ? 'bg-[#FDECEC] text-[#8B1A1A]'
                                  : 'bg-[#E8F6F0] text-[#0B5E3B]'
                            }`}
                          >
                            {TX_LABEL[tx.tx_type]}
                          </span>
                          <span className="font-mono text-xs font-extrabold text-[#0B5E3B]">
                            {mat?.code ?? tx.material_id}
                          </span>
                          {tx.no_bonan && (
                            <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#0B5E3B]">
                              {tx.no_bonan}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs font-bold text-[#0B5E3B]">{mat?.name ?? '-'}</p>
                        <p className="text-[11px] text-[#4C6B5D]">
                          Qty: <strong className="text-[#0B5E3B]">{tx.qty}</strong> • Operator:{' '}
                          <strong className="text-[#0B5E3B]">{tx.operator_name}</strong>
                        </p>
                      </div>

                      {canUndo && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: 'Konfirmasi Undo Transaksi',
                              message: `Apakah Anda yakin ingin membatalkan (Undo) transaksi ${tx.tx_type} sebanyak ${tx.qty}? Saldo stok akan dikembalikan otomatis.`,
                              confirmLabel: 'Ya, Undo',
                              danger: true,
                            });
                            if (!ok) return;
                            const r = await undoTransaction(tx.id);
                            notify({
                              type: r.ok ? 'success' : 'error',
                              title: r.ok ? 'Undo Berhasil' : 'Undo Gagal',
                              message: r.ok ? 'Transaksi berhasil dibatalkan (Undo).' : r.error || 'Gagal Undo.',
                            });
                          }}
                          className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-bold text-[#0B5E3B] shadow-xs active:scale-95"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          Undo
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </ClayCard>
        )}
      </div>

      {/* Drawer Notifikasi Stok Minimum */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#072E1E]/45 p-3 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-notif-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotifOpen(false);
          }}
        >
          <div className="clay-card max-h-[85vh] w-full max-w-md overflow-y-auto p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="stock-notif-modal-title" className="text-base font-extrabold text-[#0B5E3B]">
                Notifikasi Stok ({totalAlertCount})
              </h3>
              <button
                type="button"
                aria-label="Tutup notifikasi stok"
                onClick={() => setNotifOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {lowStockAlerts.length === 0 && overstockAlerts.length === 0 ? (
                <p className="text-xs text-[#4C6B5D]">
                  Tidak ada peringatan stok minimum atau overstock saat ini.
                </p>
              ) : (
                <>
                  {lowStockAlerts.map(({ material, totalQty, status }) => (
                    <button
                      key={material.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onOpenMaterial(material.id);
                      }}
                      className={`flex w-full items-center justify-between p-3 text-left ${
                        status === 'habis' ? 'clay-card-danger' : 'clay-card-warn'
                      }`}
                    >
                      <div>
                        <p className="font-mono text-xs font-extrabold">{material.code}</p>
                        <p className="text-xs font-bold">{material.name}</p>
                      </div>
                      <StatusBadge status={status} qty={totalQty} unit={material.unit} />
                    </button>
                  ))}
                  {overstockAlerts.map(({ material, totalQty, status }) => (
                    <button
                      key={`over-${material.id}`}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onOpenMaterial(material.id);
                      }}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#90CAF9] bg-[#E3F2FD] p-3 text-left text-[#0D47A1]"
                    >
                      <div>
                        <p className="font-mono text-xs font-extrabold">{material.code}</p>
                        <p className="text-xs font-bold">{material.name}</p>
                        <p className="text-[10px] opacity-85">Max: {material.max_stock} {material.unit}</p>
                      </div>
                      <StatusBadge status={status} qty={totalQty} unit={material.unit} />
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
