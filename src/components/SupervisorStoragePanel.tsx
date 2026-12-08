import React, { useCallback, useEffect, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Lock,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { PinModal } from './clay/PinModal';
import { useInvora } from '../lib/store';
import type { DbGroup, DbKey, DbStorageInfo, SupervisorStoragePayload } from '../types/invora';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const GROUP_LABELS: Record<DbGroup | 'inti', string> = {
  inti: 'Inti (Master & Saldo)',
  label: 'Label & QR',
  transaksi: 'Transaksi & Audit',
  penyerahan: 'Data Penyerahan',
};

const ROLE_BADGE: Record<DbStorageInfo['role'], { text: string; cls: string }> = {
  core: { text: 'INTI (TIDAK DIRESET)', cls: 'bg-[#0B5E3B] text-white' },
  active: { text: 'AKTIF', cls: 'bg-[#2E7D32] text-white' },
  previous: { text: 'SEBELUMNYA (READ)', cls: 'bg-[#1565C0] text-white' },
  pending_reset: { text: 'SIAP RESET', cls: 'bg-[#D9822B] text-white' },
  standby: { text: 'STANDBY', cls: 'bg-[#E8F6F0] text-[#0B5E3B]' },
};

const TABLES_PER_GROUP: Record<DbGroup | 'inti', string[]> = {
  inti: ['materials', 'racks', 'stocks', 'plants', 'storlocs', 'categories', 'departments', 'reasons', 'pemakaian_bulanan'],
  label: ['material_labels'],
  transaksi: ['stock_transactions', 'audit_logs'],
  penyerahan: ['bonan_headers', 'bonan_items'],
};

type PinAction =
  | { kind: 'rotate'; group: DbGroup }
  | { kind: 'reset'; db: DbStorageInfo; allowWithoutArchive: boolean };

export const SupervisorStoragePanel: React.FC = () => {
  const { authToken, notify, confirmAction, syncNow } = useInvora();
  const [data, setData] = useState<SupervisorStoragePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyDb, setBusyDb] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string>('');
  const [pinAction, setPinAction] = useState<PinAction | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const loadStorage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/supervisor/storage', {
        credentials: 'same-origin',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const json = (await res.json().catch(() => ({}))) as Partial<SupervisorStoragePayload> & { error?: string };
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Memuat Storage', message: json.error || 'Tidak dapat memuat status D1.' });
        return;
      }
      setData(json as SupervisorStoragePayload);
    } catch {
      notify({ type: 'error', title: 'Koneksi Gagal', message: 'Pastikan terhubung ke Worker Cloudflare D1.' });
    } finally {
      setLoading(false);
    }
  }, [authToken, notify]);

  useEffect(() => {
    void loadStorage();
  }, [loadStorage]);

  // Ekspor seluruh tabel pada 1 DB secara paginated (500 baris/request) lalu susun file .xlsx di browser (tanpa R2 & hemat CPU Worker)
  const handleExportArchive = async (dbInfo: DbStorageInfo) => {
    const ok = await confirmAction({
      title: dbInfo.dbKey === 'ALPA1' ? 'Konfirmasi Unduh Backup ALPA1' : `Konfirmasi Unduh Arsip ${dbInfo.dbKey}`,
      message:
        dbInfo.dbKey === 'ALPA1'
          ? 'Unduh seluruh data master, rak, dan saldo stok ALPA1 ke file Excel (.xlsx) untuk backup?'
          : `Unduh seluruh data ${dbInfo.dbKey} (${dbInfo.rowCount} baris) ke file Excel (.xlsx) dan simpan ringkasan pemakaian bulanan?`,
      confirmLabel: 'Ya, Unduh Excel',
      danger: false,
    });
    if (!ok) return;
    setBusyDb(dbInfo.dbKey);
    setProgressText(`Menyiapkan ekspor ${dbInfo.dbKey}...`);
    try {
      const tables = TABLES_PER_GROUP[dbInfo.group];
      const wb = new ExcelJS.Workbook();
      wb.creator = 'INVORA WMS - PT Dellifood Sentosa Corpindo';
      wb.created = new Date();

      let totalRowsExported = 0;
      let periodStart: string | null = null;
      let periodEnd: string | null = null;

      for (const table of tables) {
        const ws = wb.addWorksheet(table.slice(0, 31));
        let offset = 0;
        const limit = 500;
        let hasMore = true;
        let headerAdded = false;

        while (hasMore) {
          setProgressText(`Mengunduh ${dbInfo.dbKey} • ${table} (baris ${offset + 1}...)`);
          const res = await fetch(
            `/api/supervisor/export/${dbInfo.dbKey}?table=${encodeURIComponent(table)}&limit=${limit}&offset=${offset}`,
            {
              credentials: 'same-origin',
              headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
            }
          );
          const page = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            rows?: Record<string, unknown>[];
            hasMore?: boolean;
            error?: string;
          };
          if (!res.ok || !page.ok) {
            throw new Error(page.error || `Gagal mengambil halaman ekspor ${table}`);
          }

          const rows = page.rows ?? [];
          if (rows.length > 0) {
            if (!headerAdded) {
              const cols = Object.keys(rows[0]);
              ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(32, Math.max(14, c.length + 4)) }));
              ws.getRow(1).font = { bold: true };
              headerAdded = true;
            }
            for (const row of rows) {
              ws.addRow(row);
              const ts = String(row.created_at ?? row.printed_at ?? '');
              if (ts) {
                if (!periodStart || ts < periodStart) periodStart = ts;
                if (!periodEnd || ts > periodEnd) periodEnd = ts;
              }
            }
            totalRowsExported += rows.length;
          }

          offset += rows.length;
          hasMore = Boolean(page.hasMore) && rows.length > 0;
        }
      }

      setProgressText(`Menyusun file Excel ${dbInfo.dbKey}...`);
      const buffer = await wb.xlsx.writeBuffer();
      const dateStr = new Date().toISOString().slice(0, 10);
      const fileName =
        dbInfo.dbKey === 'ALPA1'
          ? `INVORA_BACKUP_ALPA1_${dateStr}.xlsx`
          : `INVORA_ARSIP_${dbInfo.dbKey}_${dbInfo.group.toUpperCase()}_${dateStr}.xlsx`;

      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      // Konfirmasi ke ALPA1 agar ringkasan pemakaian bulanan disimpan & kunci Reset terbuka
      const confirmRes = await fetch('/api/supervisor/archive/confirm', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({
          targetDb: dbInfo.dbKey,
          fileName,
          fileFormat: 'xlsx',
          rowCount: totalRowsExported,
          sizeBytes: dbInfo.sizeBytes,
          periodStart,
          periodEnd,
        }),
      });
      const confirmJson = (await confirmRes.json().catch(() => ({}))) as {
        ok?: boolean;
        summarySavedRows?: number;
        error?: string;
      };
      if (!confirmRes.ok) {
        throw new Error(confirmJson.error || 'File terunduh, namun gagal mencatat konfirmasi arsip di ALPA1.');
      }

      notify({
        type: 'success',
        title: dbInfo.dbKey === 'ALPA1' ? 'Backup ALPA1 Selesai' : `Arsip ${dbInfo.dbKey} Selesai`,
        message: `${fileName} (${totalRowsExported} baris) berhasil diunduh.${
          dbInfo.dbKey !== 'ALPA1' ? ' Kunci Reset sekarang terbuka.' : ' Simpan ke Google Drive perusahaan.'
        }`,
      });
      await loadStorage();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Gagal Ekspor Arsip',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat ekspor.',
      });
    } finally {
      setBusyDb(null);
      setProgressText('');
    }
  };

  const handleRetryQueue = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Proses Ulang Antrean',
      message: 'Proses ulang seluruh baris antrean pencatatan yang tertunda ke database aktif sekarang?',
      confirmLabel: 'Ya, Proses Ulang',
      danger: false,
    });
    if (!ok) return;
    setBusyDb('QUEUE');
    try {
      const res = await fetch('/api/supervisor/queue/retry', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; succeeded?: number; failed?: number; error?: string };
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Proses Antrean', message: json.error || 'Coba lagi nanti.' });
        return;
      }
      notify({
        type: 'success',
        title: 'Antrean Diproses',
        message: `Berhasil: ${json.succeeded ?? 0}, Gagal: ${json.failed ?? 0}.`,
      });
      await loadStorage();
    } finally {
      setBusyDb(null);
    }
  };

  const handlePinConfirm = async (pin: string): Promise<{ ok: boolean; error?: string }> => {
    if (!pinAction) return { ok: false, error: 'Aksi tidak ditemukan.' };

    if (pinAction.kind === 'rotate') {
      const res = await fetch('/api/supervisor/rotate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ group: pinAction.group, pin }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; rotation?: { active_db: DbKey } };
      if (!res.ok) return { ok: false, error: json.error || 'Rotasi gagal.' };
      setPinAction(null);
      notify({
        type: 'success',
        title: 'Rotasi Berhasil',
        message: `Database aktif kelompok ${pinAction.group.toUpperCase()} kini berpindah ke ${json.rotation?.active_db}.`,
      });
      await loadStorage();
      await syncNow();
      return { ok: true };
    }

    const res = await fetch(`/api/supervisor/reset/${pinAction.db.dbKey}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: authHeaders(),
      body: JSON.stringify({ pin, allowWithoutArchive: pinAction.allowWithoutArchive }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      summarySavedRows?: number;
      carriedItems?: number;
    };
    if (!res.ok) return { ok: false, error: json.error || 'Reset gagal.' };
    setPinAction(null);
    notify({
      type: 'success',
      title: `Reset ${pinAction.db.dbKey} Selesai`,
      message: `Ringkasan bulanan: ${json.summarySavedRows ?? 0} baris${
        (json.carriedItems ?? 0) > 0 ? `, carry-over Bonan BELUM CLOSE: ${json.carriedItems} item.` : '.'
      }`,
    });
    await loadStorage();
    await syncNow();
    return { ok: true };
  };

  const warningDbs = (data?.databases ?? []).filter((d) => d.status === 'warning' || d.status === 'critical');

  return (
    <ClayCard className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
            <HardDrive aria-hidden="true" className="h-4 w-4 text-[#2E7D32]" />
            Panel Supervisor: 10 Database D1 (ALPA1-ALPA10)
          </h2>
          <p className="text-xs text-[#4C6B5D]">
            Paket Gratis Cloudflare: 10 DB × 500 MB = 5 GB. Peringatan di 70%, wajib rotasi di 90% (±450 MB).
          </p>
        </div>
        <ClayButton variant="white" onClick={() => void loadStorage()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </ClayButton>
      </div>

      {progressText && (
        <div className="rounded-2xl border border-[#2E7D32]/30 bg-[#E8F6F0] px-3.5 py-2.5 text-xs font-bold text-[#0B5E3B]">
          {progressText}
        </div>
      )}

      {warningDbs.length > 0 && (
        <div className="clay-card-danger space-y-1 px-3.5 py-3 text-xs">
          <p className="flex items-center gap-1.5 font-extrabold">
            <ShieldAlert className="h-4 w-4" />
            Peringatan Kapasitas Database!
          </p>
          {warningDbs.map((d) => (
            <p key={d.dbKey}>
              • <strong>{d.dbKey}</strong> ({GROUP_LABELS[d.group]}): terisi <strong>{d.usagePct}%</strong> (
              {formatBytes(d.sizeBytes)} / 500 MB): {d.status === 'critical' ? 'WAJIB ROTASI SEGERA' : 'Siapkan arsip & rotasi'}.
            </p>
          ))}
        </div>
      )}

      {data && (
        <>
          {/* Ringkasan Akun & Antrean */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#F5FBF8] p-3 text-xs">
              <p className="font-bold text-[#4C6B5D]">Total Pemakaian Akun (10 DB)</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#0B5E3B]">
                {formatBytes(data.totalBytes)} <span className="text-xs font-bold text-[#4C6B5D]">/ 5 GB ({data.totalUsagePct}%)</span>
              </p>
            </div>
            <div className="rounded-2xl bg-[#F5FBF8] p-3 text-xs">
              <p className="font-bold text-[#4C6B5D]">Ringkasan Pemakaian Bulanan (ALPA1)</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#0B5E3B]">{data.monthlySummaryCount} baris</p>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-[#F5FBF8] p-3 text-xs">
              <div>
                <p className="font-bold text-[#4C6B5D]">Antrean Pencatatan (a-b-c)</p>
                <p className={`mt-0.5 text-lg font-extrabold ${data.pendingQueueCount > 0 ? 'text-[#C62828]' : 'text-[#2E7D32]'}`}>
                  {data.pendingQueueCount} pending
                </p>
              </div>
              {data.pendingQueueCount > 0 && (
                <ClayButton variant="primary" onClick={() => void handleRetryQueue()} disabled={busyDb === 'QUEUE'}>
                  Retry
                </ClayButton>
              )}
            </div>
          </div>

          {/* Kontrol Rotasi 3 Kelompok */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">Rotasi Database Aktif (Melingkar 3 Slot)</h3>
            <div className="grid gap-2.5 md:grid-cols-3">
              {data.rotations.map((rot) => (
                <div key={rot.group_name} className="rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8] p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold uppercase text-[#0B5E3B]">{GROUP_LABELS[rot.group_name]}</span>
                    <span className="rounded-full bg-[#2E7D32] px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                      Aktif: {rot.active_db}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[11px] text-[#4C6B5D]">
                    <p>Sebelumnya (Riwayat): <strong>{rot.previous_db ?? '-'}</strong></p>
                    <p>Menunggu Reset: <strong className={rot.pending_reset_db ? 'text-[#9A5200]' : ''}>{rot.pending_reset_db ?? '-'}</strong></p>
                  </div>
                  <ClayButton
                    variant="white"
                    fullWidth
                    disabled={Boolean(busyDb)}
                    onClick={() => setPinAction({ kind: 'rotate', group: rot.group_name })}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    Rotasi ke Slot Berikutnya
                  </ClayButton>
                </div>
              ))}
            </div>
          </div>

          {/* Daftar 10 Database ALPA1..ALPA10 */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">Status 10 Database Cloudflare D1</h3>
            <div className="grid gap-2.5 md:grid-cols-2">
              {data.databases.map((dbInfo) => {
                const badge = ROLE_BADGE[dbInfo.role];
                const barColor =
                  dbInfo.status === 'critical'
                    ? 'bg-[#C62828]'
                    : dbInfo.status === 'warning'
                      ? 'bg-[#B45309]'
                      : 'bg-[#2E7D32]';
                const canReset = dbInfo.dbKey !== 'ALPA1' && dbInfo.role !== 'active';
                const resetLockedByArchive = dbInfo.group !== 'label' && !dbInfo.archiveReady;

                return (
                  <div key={dbInfo.dbKey} className="rounded-2xl border border-[#A7D7C5]/70 bg-white p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Database className="h-4 w-4 text-[#0B5E3B]" />
                        <span className="font-mono text-sm font-extrabold text-[#0B5E3B]">{dbInfo.dbKey}</span>
                        <span className="text-[11px] text-[#4C6B5D]">{GROUP_LABELS[dbInfo.group]}</span>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>{badge.text}</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#4C6B5D]">
                        <span>{formatBytes(dbInfo.sizeBytes)} / 500 MB ({dbInfo.rowCount.toLocaleString('id-ID')} baris)</span>
                        <span className="font-extrabold text-[#0B5E3B]">{dbInfo.usagePct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8F6F0]">
                        <div className={`h-full transition-all ${barColor}`} style={{ width: `${Math.min(100, Math.max(2, dbInfo.usagePct))}%` }} />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <ClayButton
                        variant={dbInfo.dbKey === 'ALPA1' ? 'primary' : 'mint'}
                        disabled={Boolean(busyDb)}
                        onClick={() => void handleExportArchive(dbInfo)}
                        className="min-h-[36px] flex-1 px-2.5 py-1 text-[11px]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {dbInfo.dbKey === 'ALPA1' ? 'Unduh Backup (.xlsx)' : 'Unduh Arsip (.xlsx)'}
                      </ClayButton>

                      {canReset && (
                        <ClayButton
                          variant={resetLockedByArchive ? 'white' : 'danger'}
                          disabled={Boolean(busyDb) || resetLockedByArchive}
                          onClick={() =>
                            setPinAction({
                              kind: 'reset',
                              db: dbInfo,
                              allowWithoutArchive: dbInfo.group === 'label' && !dbInfo.archiveReady,
                            })
                          }
                          className="min-h-[36px] flex-1 px-2.5 py-1 text-[11px]"
                        >
                          {resetLockedByArchive ? <Lock className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                          {resetLockedByArchive
                            ? 'Reset Terkunci'
                            : dbInfo.group === 'label' && !dbInfo.archiveReady
                              ? 'Reset (Tanpa Arsip)'
                              : 'Reset DB'}
                        </ClayButton>
                      )}
                    </div>

                    {dbInfo.archiveReady && dbInfo.dbKey !== 'ALPA1' && (
                      <p className="flex items-center gap-1 text-[10px] font-bold text-[#2E7D32]">
                        <CheckCircle2 aria-hidden="true" className="h-3 w-3" /> Arsip sudah diunduh, Reset terbuka (wajib PIN Supervisor).
                      </p>
                    )}
                    {canReset && dbInfo.group === 'label' && !dbInfo.archiveReady && (
                      <p className="flex items-center gap-1 text-[10px] font-semibold text-[#9A5200]">
                        <AlertTriangle aria-hidden="true" className="h-3 w-3" /> Disarankan unduh arsip label dulu sebelum reset.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Riwayat Arsip & Audit Supervisor */}
          {data.archives.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                <Archive className="h-3.5 w-3.5" /> Riwayat Arsip & Reset Terbaru ({data.archives.length})
              </h3>
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {data.archives.slice(0, 10).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5FBF8] px-3 py-2 text-[11px]">
                    <div>
                      <span className="font-mono font-extrabold text-[#0B5E3B]">{a.target_db}</span> •{' '}
                      <span className="font-bold">{a.file_name}</span> ({a.row_count} baris) oleh {a.downloaded_by_name}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        a.status === 'RESET_DONE' ? 'bg-[#E8F6F0] text-[#0B5E3B]' : 'bg-[#FFF3E0] text-[#E65100]'
                      }`}
                    >
                      {a.status === 'RESET_DONE' ? 'SUDAH DIRESET' : 'TERUNDUH'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <PinModal
        open={Boolean(pinAction)}
        title={
          pinAction?.kind === 'rotate'
            ? `Konfirmasi Rotasi ${pinAction.group.toUpperCase()}`
            : `Konfirmasi Reset ${pinAction?.db.dbKey ?? ''}`
        }
        description={
          pinAction?.kind === 'rotate'
            ? 'Masukkan PIN Supervisor Anda untuk memindahkan database aktif ke slot berikutnya.'
            : pinAction?.db.group === 'penyerahan'
              ? 'Bonan BELUM CLOSE akan otomatis dipindahkan (carry-over) ke DB aktif sebelum reset. Masukkan PIN Supervisor.'
              : 'Seluruh isi database target akan dikosongkan. Masukkan PIN Supervisor Anda untuk melanjutkan.'
        }
        onClose={() => setPinAction(null)}
        onConfirm={handlePinConfirm}
      />
    </ClayCard>
  );
};
