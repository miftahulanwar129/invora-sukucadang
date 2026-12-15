import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Database,
  Download,
  HardDrive,
  History,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Smartphone,
  Sun,
  Tag,
  UserCircle2,
} from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput } from '../components/clay/ClayInput';
import { DesignSystemShowcase } from '../components/clay/DesignSystemShowcase';
import { SupervisorStoragePanel } from '../components/SupervisorStoragePanel';
import { OfflineQueuePanel } from '../components/OfflineQueuePanel';
import { useInvora } from '../lib/store';
import { usePwaInstall } from '../pwa/registerSw';

interface MorePageProps {
  onGoHandover: () => void;
  onGoLabels: () => void;
  onGoDatabase: () => void;
  onGoProfile: () => void;
}

const GUIDE_SECTIONS = [
  {
    id: 'akses',
    title: '1. Login NIK & Mode Guest',
    steps: [
      'Masuk dengan NIK dan password untuk membuka transaksi stok, Database, serta Cetak Label & QR.',
      'Mode Guest (tanpa login) hanya dapat melihat Beranda ringkas, BIN Loc, lokasi rak, dan hasil scan.',
      'Riwayat transaksi dan Audit Trail mencatat nama & NIK user yang sedang login secara otomatis.',
    ],
  },
  {
    id: 'binloc',
    title: '2. Pencarian BIN Loc, Filter & Stok Jalur',
    steps: [
      'Gunakan kolom pencarian di BIN Loc untuk mencari Kode Barang, nama, alias (toleran typo), atau kode rak.',
      'Tekan tombol Filter untuk memilih dropdown Kategori dan StorLoc secara spesifik.',
      'Stok Jalur dikelompokkan otomatis berdasarkan Kode Barang, StorLoc, dan Plant yang sama.',
    ],
  },
  {
    id: 'transaksi',
    title: '3. Transaksi Stok (Goods Receipt, Bonan, Mutasi, Return, Adjust)',
    steps: [
      'Goods Receipt: catat barang masuk baru ke rak & plant tujuan, mendukung multi-item dan scan Label QR.',
      'Bonan (OUT): nomor Bonan otomatis format ddmmyynobon, lengkapi No Mesin, No SPK, Departement, Penerima, dan PJ.',
      'Mutasi & Return: pindah stok antar rak atau kembalikan sisa material berdasarkan No Bonan.',
      'Adjust & Undo: khusus Pengawas/Admin; seluruh transaksi terbaru otomatis tampil di urutan paling atas Riwayat.',
    ],
  },
  {
    id: 'label',
    title: '4. Cetak Label 103 (63 × 31 mm) & Scan QR',
    steps: [
      'Pada tab Label Material, pilih Kode Barang dan isi field lainnya sesuai kebutuhan (opsional), lalu klik Tambah ke Daftar atau Simpan & Tambah ke Pratinjau.',
      'Pratinjau Label 103 tersusun 3 kolom × 4 baris (landscape 63 × 31 mm di kertas A4) dengan titik/badge Plant & StorLoc terpisah sesuai warnanya.',
      'Gunakan tombol Tandai, +1, Tambah Label, atau Hapus di pratinjau sebelum klik Cetak Label 103.',
    ],
  },
  {
    id: 'database',
    title: '5. Database Master, Import Excel & Tandai',
    steps: [
      'Kelola master Barang (Stok Minimum & Maksimal kondisional), Rak (format A1), Plant (warna), StorLoc (warna), Kategori, dan Departement.',
      'Gunakan Template Excel & Import Excel untuk input massal, serta fitur Tandai untuk hapus massal (Admin/Pengawas).',
    ],
  },
];

export const MorePage: React.FC<MorePageProps> = ({ onGoHandover, onGoLabels, onGoDatabase, onGoProfile }) => {
  const {
    role,
    currentUser,
    permissions,
    pageAccess,
    theme,
    toggleTheme,
    auditLogs,
    pendingSyncCount,
    backendMode,
    lastSyncAt,
    syncNow,
    exportBackupJson,
    notify,
    confirmAction,
    logoutToAuthScreen,
  } = useInvora();

  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const [showDesignSystem, setShowDesignSystem] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(25);
  const [openSectionId, setOpenSectionId] = useState<string>('akses');

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.actor_name.toLowerCase().includes(q) ||
        log.actor_nik.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q)
    );
  }, [auditLogs, auditQuery]);

  const auditTotalPages = Math.max(1, Math.ceil(filteredAuditLogs.length / auditPageSize));
  const safeAuditPage = Math.min(auditPage, auditTotalPages);
  const pagedAuditLogs = useMemo(
    () => filteredAuditLogs.slice((safeAuditPage - 1) * auditPageSize, safeAuditPage * auditPageSize),
    [auditPageSize, filteredAuditLogs, safeAuditPage]
  );

  if (showDesignSystem) {
    return <DesignSystemShowcase onBack={() => setShowDesignSystem(false)} />;
  }

  const handleDownloadBackup = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Unduh Backup',
      message: 'Unduh file backup JSON data INVORA ke perangkat Anda sekarang?',
      confirmLabel: 'Ya, Unduh',
      danger: false,
    });
    if (!ok) return;
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invora-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white keep-light p-1.5 shadow-sm">
          <img src="/mayora-logo.png" alt="Logo Mayora" className="h-full w-full object-contain" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-white">Menu Lainnya & Panduan</h1>
          <p className="text-xs text-[#D4EFE4]">
            {currentUser ? `${currentUser.name} (${currentUser.role.toUpperCase()})` : 'Mode Guest (Read-Only)'}
          </p>
        </div>
      </ClayCard>

      {/* Menu Utama Smartphone & Akses Cepat: Database, Label QR, & Buku Panduan */}
      <ClayCard className="space-y-2.5">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">Menu Utama</h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {pageAccess.handover !== 'none' && (
            <ClayButton variant="primary" fullWidth onClick={onGoHandover}>
              <ClipboardCheck className="h-4 w-4" />
              Data Penyerahan
            </ClayButton>
          )}

          {permissions.canAccessDatabase && pageAccess.database !== 'none' && (
            <ClayButton variant="primary" fullWidth onClick={onGoDatabase}>
              <Database className="h-4 w-4" />
              Database
            </ClayButton>
          )}

          {pageAccess.labels !== 'none' && (
            <ClayButton variant="dark" fullWidth onClick={onGoLabels}>
              <Tag className="h-4 w-4" />
              Label & QR
            </ClayButton>
          )}

          <ClayButton
            variant={guideOpen ? 'primary' : 'mint'}
            fullWidth
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
          >
            <BookOpen className="h-4 w-4" />
            Buku Panduan
          </ClayButton>
        </div>
      </ClayCard>

      {/* Buku Panduan Penggunaan INVORA */}
      {guideOpen && (
        <ClayCard className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <BookOpen className="h-4 w-4 text-[#2E7D32]" />
              Buku Panduan INVORA
            </h2>
            <span className="rounded-full bg-[#E8F6F0] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
              5 Modul
            </span>
          </div>

          <div className="space-y-2">
            {GUIDE_SECTIONS.map((sec) => {
              const isOpen = openSectionId === sec.id;
              return (
                <div key={sec.id} className="overflow-hidden rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8]">
                  <button
                    type="button"
                    onClick={() => setOpenSectionId(isOpen ? '' : sec.id)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-extrabold text-[#0B5E3B]"
                  >
                    <span>{sec.title}</span>
                    {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                  </button>
                  {isOpen && (
                    <ul className="space-y-1.5 border-t border-[#A7D7C5]/45 bg-white px-4 py-2.5 text-xs text-[#4C6B5D]">
                      {sec.steps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E7D32]" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </ClayCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ClayCard className="space-y-2.5">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">Akun & Tampilan</h2>
          {pageAccess.profile !== 'none' && (
            <ClayButton variant="mint" fullWidth onClick={onGoProfile}>
              <UserCircle2 className="h-5 w-5" />
              {currentUser ? 'Halaman Profil & Ubah Password' : 'Akun & Login NIK'}
            </ClayButton>
          )}

          <ClayButton variant="white" fullWidth onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-5 w-5 text-[#FFD180]" /> : <Moon className="h-5 w-5" />}
            {theme === 'dark' ? 'Beralih ke Mode Terang' : 'Aktifkan Tema Dark Mode'}
          </ClayButton>

          <ClayButton variant="white" fullWidth onClick={() => setShowDesignSystem(true)}>
            <Palette className="h-5 w-5" />
            Design System Claymorphism
          </ClayButton>

          {permissions.canAccessUserDatabase && (
            <>
              <ClayButton variant={storageOpen ? 'primary' : 'mint'} fullWidth onClick={() => setStorageOpen((v) => !v)}>
                <HardDrive className="h-5 w-5" />
                Panel Storage, Rotasi & Arsip D1 (10 DB)
              </ClayButton>
              <ClayButton variant={auditOpen ? 'primary' : 'white'} fullWidth onClick={() => setAuditOpen((v) => !v)}>
                <History className="h-5 w-5" />
                Log Audit Aktivitas ({auditLogs.length})
              </ClayButton>
            </>
          )}

          {canInstall && (
            <ClayButton
              variant="dark"
              fullWidth
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Install Aplikasi INVORA?',
                  message: 'Pasang aplikasi INVORA ke layar utama perangkat Anda sebagai PWA?',
                  confirmLabel: 'Ya, Install',
                  danger: false,
                });
                if (!ok) return;
                await promptInstall();
              }}
            >
              <Smartphone className="h-5 w-5" />
              Install Aplikasi INVORA ke HP (PWA)
            </ClayButton>
          )}
          {isInstalled && (
            <p className="text-center text-xs font-bold text-[#2E7D32]">Aplikasi sudah terpasang sebagai PWA.</p>
          )}
        </ClayCard>

        <ClayCard className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">Sinkronisasi & Backup</h2>
          <div className="rounded-2xl bg-[#F5FBF8] p-3.5 text-xs text-[#4C6B5D] space-y-1">
            <p>
              Status Backend:{' '}
              <strong className="text-[#0B5E3B]">
                {backendMode === 'cloudflare-d1' ? 'Cloudflare D1' : 'Cache Lokal Offline'}
              </strong>
            </p>
            <p>
              Antrean Offline: <strong className="text-[#0B5E3B]">{pendingSyncCount} item</strong>
            </p>
            <p>
              Sinkronisasi Terakhir:{' '}
              <strong className="text-[#0B5E3B]">
                {lastSyncAt ? new Date(lastSyncAt).toLocaleString('id-ID') : 'Belum pernah'}
              </strong>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <ClayButton
              variant="white"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Konfirmasi Sinkronisasi',
                  message: 'Sinkronkan ulang seluruh data lokal dengan database Cloudflare D1 sekarang?',
                  confirmLabel: 'Ya, Sinkronkan',
                  danger: false,
                });
                if (!ok) return;
                await syncNow();
                notify({ type: 'success', title: 'Sinkronisasi Selesai', message: 'Data lokal telah diperbarui dari D1.' });
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Sinkronkan
            </ClayButton>
            <ClayButton variant="white" onClick={() => void handleDownloadBackup()}>
              <Download className="h-4 w-4" />
              Unduh Backup
            </ClayButton>
          </div>

          <ClayButton variant="danger" fullWidth onClick={() => void logoutToAuthScreen()}>
            <LogOut className="h-5 w-5" />
            {role !== 'guest' ? 'Keluar Akun' : 'Kembali ke Halaman Login'}
          </ClayButton>
        </ClayCard>
      </div>

      {/* Panel Antrean Transaksi Lokal (Lihat & Update Manual ke D1) */}
      <OfflineQueuePanel />

      {/* Panel Supervisor Storage, Rotasi & Reset 10 DB D1 (Admin & Pengawas) */}
      {storageOpen && permissions.canAccessUserDatabase && <SupervisorStoragePanel />}

      {/* Log Audit Aktivitas Lengkap (Admin & Pengawas) */}
      {auditOpen && permissions.canAccessUserDatabase && (
        <ClayCard className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <History className="h-4 w-4 text-[#2E7D32]" />
              Log Audit Aktivitas ({filteredAuditLogs.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-full sm:w-56">
                <ClayInput
                  placeholder="Cari actor, aksi, atau ringkasan..."
                  value={auditQuery}
                  onChange={(e) => {
                    setAuditQuery(e.target.value);
                    setAuditPage(1);
                  }}
                />
              </div>
              <select
                aria-label="Jumlah baris log audit"
                value={auditPageSize}
                onChange={(e) => {
                  setAuditPageSize(Number(e.target.value));
                  setAuditPage(1);
                }}
                className="clay-input min-h-[42px] w-24 px-2.5 py-1.5 text-xs font-bold"
              >
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
                <option value={100}>100 / hal</option>
              </select>
            </div>
          </div>

          {pagedAuditLogs.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4C6B5D]">Belum ada log audit yang cocok.</p>
          ) : (
            <>
              <div className="auto-fade-scroll max-h-96 space-y-2 overflow-y-auto pr-1">
                {pagedAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-1 rounded-2xl border border-[#A7D7C5]/55 bg-[#F5FBF8] p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#0B5E3B] px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                          {log.action}
                        </span>
                        <span className="font-extrabold text-[#0B5E3B]">
                          {log.actor_name} ({log.actor_nik})
                        </span>
                      </div>
                      <p className="text-[#4C6B5D]">{log.summary}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-bold text-[#4C6B5D]">
                      {new Date(log.created_at).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>
              {auditTotalPages > 1 && (
                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <ClayButton
                    variant="white"
                    disabled={safeAuditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] px-3 py-1 text-xs"
                  >
                    Sebelumnya
                  </ClayButton>
                  <span className="font-bold text-[#4C6B5D]">
                    Hal {safeAuditPage} / {auditTotalPages} ({filteredAuditLogs.length} log)
                  </span>
                  <ClayButton
                    variant="white"
                    disabled={safeAuditPage >= auditTotalPages}
                    onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                    className="min-h-[36px] px-3 py-1 text-xs"
                  >
                    Berikutnya
                  </ClayButton>
                </div>
              )}
            </>
          )}
        </ClayCard>
      )}
    </div>
  );
};
