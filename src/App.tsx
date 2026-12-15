import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Moon, RefreshCw, Sun, X } from 'lucide-react';
import { BottomNav, type NavTab } from './components/clay/BottomNav';
import { ClayButton } from './components/clay/ClayButton';
import { GooeyNotification } from './components/clay/GooeyNotification';
import { ForcePasswordModal } from './components/ForcePasswordModal';
import { MaterialDetailModal } from './components/MaterialDetailModal';
import { OfflineQueuePanel } from './components/OfflineQueuePanel';
import { RackDetailModal } from './components/RackDetailModal';
import { ScannerModal } from './components/ScannerModal';
import { InvoraProvider, useInvora } from './lib/store';
import { AuthPage } from './pages/AuthPage';
import { BinLocPage } from './pages/BinLocPage';
import { DashboardPage } from './pages/DashboardPage';
import { MorePage } from './pages/MorePage';
import { ProfilePage } from './pages/ProfilePage';
import type { PageKey, TxType } from './types/invora';

const DatabasePage = lazy(() => import('./pages/DatabasePage').then((m) => ({ default: m.DatabasePage })));
const HandoverPage = lazy(() => import('./pages/HandoverPage').then((m) => ({ default: m.HandoverPage })));
const LabelsPage = lazy(() => import('./pages/LabelsPage').then((m) => ({ default: m.LabelsPage })));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })));

const PageSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" className="space-y-4">
    <p className="text-xs font-bold text-[#4C6B5D]">Memuat halaman...</p>
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="clay-card h-24 w-full" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="clay-card h-20" />
        <div className="clay-card h-20" />
        <div className="clay-card h-20" />
        <div className="clay-card h-20" />
      </div>
      <div className="clay-card h-56 w-full" />
    </div>
  </div>
);

const InvoraShell: React.FC = () => {
  const { isReady, role, currentUser, pageAccess, materials, racks, theme, toggleTheme, isOnline, isSyncing, backendMode, pendingSyncCount, syncNow, notify } = useInvora();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(null);
  const [activeRackId, setActiveRackId] = useState<string | null>(null);

  const [txPresetType, setTxPresetType] = useState<Exclude<TxType, 'UNDO'> | 'OPNAME'>('IN');
  const [txPresetMaterialId, setTxPresetMaterialId] = useState<string>('');
  const [labelPresetMaterialId, setLabelPresetMaterialId] = useState<string>('');

  const lastBackAttemptRef = useRef<number>(0);

  const pushNavState = useCallback(
    (next: { tab: NavTab; materialId?: string | null; rackId?: string | null; scanner?: boolean }) => {
      if (typeof window === 'undefined') return;
      window.history.pushState(
        {
          invoraNav: true,
          tab: next.tab,
          materialId: next.materialId ?? null,
          rackId: next.rackId ?? null,
          scanner: Boolean(next.scanner),
        },
        ''
      );
    },
    []
  );

  const navigateTab = useCallback(
    (nextTab: NavTab) => {
      setScannerOpen(false);
      setActiveMaterialId(null);
      setActiveRackId(null);
      if (nextTab !== activeTab) {
        setActiveTab(nextTab);
        pushNavState({ tab: nextTab });
      }
    },
    [activeTab, pushNavState]
  );

  const openScanner = useCallback(() => {
    setScannerOpen(true);
    pushNavState({ tab: activeTab, materialId: activeMaterialId, rackId: activeRackId, scanner: true });
  }, [activeMaterialId, activeRackId, activeTab, pushNavState]);

  const closeScanner = useCallback(() => {
    setScannerOpen(false);
    if (window.history.state?.scanner) {
      window.history.back();
    }
  }, []);

  const openMaterial = useCallback(
    (id: string) => {
      setScannerOpen(false);
      setActiveRackId(null);
      setActiveMaterialId(id);
      pushNavState({ tab: activeTab, materialId: id });
    },
    [activeTab, pushNavState]
  );

  const closeMaterial = useCallback(() => {
    setActiveMaterialId(null);
    if (window.history.state?.materialId) {
      window.history.back();
    }
  }, []);

  const openRack = useCallback(
    (id: string) => {
      setScannerOpen(false);
      setActiveMaterialId(null);
      setActiveRackId(id);
      pushNavState({ tab: activeTab, rackId: id });
    },
    [activeTab, pushNavState]
  );

  const closeRack = useCallback(() => {
    setActiveRackId(null);
    if (window.history.state?.rackId) {
      window.history.back();
    }
  }, []);

  // Inisialisasi & listener tombol Kembali (Back) pada ponsel / PWA
  useEffect(() => {
    if (!role) return;
    if (!window.history.state?.invoraNav) {
      window.history.replaceState({ invoraRoot: true }, '');
      window.history.pushState(
        { invoraNav: true, tab: activeTab, materialId: null, rackId: null, scanner: false },
        ''
      );
    }

    const onPopState = (e: PopStateEvent) => {
      const st = e.state as {
        invoraNav?: boolean;
        invoraRoot?: boolean;
        tab?: NavTab;
        materialId?: string | null;
        rackId?: string | null;
        scanner?: boolean;
      } | null;

      if (st?.invoraNav) {
        setActiveTab(st.tab ?? 'home');
        setActiveMaterialId(st.materialId ?? null);
        setActiveRackId(st.rackId ?? null);
        setScannerOpen(Boolean(st.scanner));
        return;
      }

      // Jika sudah di root: tutup modal / kembali ke Beranda dulu, atau tekan 2x di Beranda untuk keluar
      if (scannerOpen || activeMaterialId || activeRackId || activeTab !== 'home') {
        setScannerOpen(false);
        setActiveMaterialId(null);
        setActiveRackId(null);
        setActiveTab('home');
        window.history.pushState(
          { invoraNav: true, tab: 'home', materialId: null, rackId: null, scanner: false },
          ''
        );
        return;
      }

      const now = Date.now();
      if (now - lastBackAttemptRef.current > 2000) {
        lastBackAttemptRef.current = now;
        window.history.pushState(
          { invoraNav: true, tab: 'home', materialId: null, rackId: null, scanner: false },
          ''
        );
        notify({
          type: 'info',
          title: 'Tekan Kembali Sekali Lagi',
          message: 'Tekan tombol kembali lagi untuk keluar dari aplikasi INVORA.',
        });
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeMaterialId, activeRackId, activeTab, notify, role, scannerOpen]);

  useEffect(() => {
    if (!role) return;
    if (pageAccess[activeTab] === 'none') {
      const order: PageKey[] = ['home', 'binloc', 'transactions', 'handover', 'labels', 'database', 'profile', 'more'];
      const fallback = order.find((k) => pageAccess[k] !== 'none') ?? 'home';
      setActiveTab(fallback);
    }
  }, [activeTab, pageAccess, role]);

  if (!isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white p-6">
        <div className="clay-card p-6 text-center">
          <p className="text-lg font-extrabold text-[#0B5E3B]">INVORA</p>
          <p className="mt-1 text-xs text-[#4C6B5D]">Menyiapkan database lokal & sinkronisasi...</p>
        </div>
      </div>
    );
  }

  if (!role) {
    return <AuthPage />;
  }

  const activeMaterial = activeMaterialId ? materials.find((m) => m.id === activeMaterialId) ?? null : null;
  const activeRack = activeRackId ? racks.find((r) => r.id === activeRackId) ?? null : null;

  const handleQuickTransaction = (materialId: string, txType: Exclude<TxType, 'UNDO'>) => {
    setActiveMaterialId(null);
    setTxPresetMaterialId(materialId);
    setTxPresetType(txType);
    navigateTab('transactions');
  };

  const handleQuickLabel = (materialId: string) => {
    setActiveMaterialId(null);
    setLabelPresetMaterialId(materialId);
    navigateTab('labels');
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-36 lg:pb-10 lg:pl-68">
      {/* Mobile Top Brand Bar dengan Logo Mayora (selalu tampil di smartphone) */}
      <header className="no-print sticky top-0 z-30 px-3.5 pt-3 lg:hidden">
        <div className="clay-card flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white keep-light p-1 shadow-xs">
              <img src="/mayora-logo.png" alt="Logo Mayora" className="h-full w-full object-contain" />
            </div>
            <div className="leading-tight">
              <p className="text-[9px] font-extrabold uppercase tracking-widest text-[#4C6B5D]">
                Dellifood Corpindo
              </p>
              <p className="text-sm font-extrabold tracking-tight text-[#0B5E3B]">INVORA</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              aria-label="Buka panel sinkronisasi dan antrean lokal"
              className={`inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold active:scale-95 ${
                pendingSyncCount > 0
                  ? 'bg-[#FFF5D9] text-[#7A4B00] ring-1 ring-amber-400/70'
                  : isOnline && backendMode === 'cloudflare-d1'
                    ? 'bg-[#E8F6F0] text-[#0B5E3B]'
                    : 'bg-[#FFF5D9] text-[#7A4B00]'
              }`}
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>
                {pendingSyncCount > 0
                  ? `Antrean (${pendingSyncCount})`
                  : isOnline && backendMode === 'cloudflare-d1'
                    ? 'Sinkron'
                    : 'Lokal'}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-[#E8F6F0] px-3 text-xs font-extrabold text-[#0B5E3B] active:scale-95"
            >
              {theme === 'dark' ? <Sun aria-hidden="true" className="h-4 w-4 text-[#FFD180]" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
              {theme === 'dark' ? 'Terang' : 'Gelap'}
            </button>
          </div>
        </div>
      </header>

      {/* Full-width responsif pada tablet & desktop tanpa menyisakan ruang kosong berlebih */}
      <main className="w-full max-w-none px-3.5 pt-3 sm:px-6 sm:pt-5 lg:px-8 lg:pt-6">
        {activeTab === 'home' && pageAccess.home !== 'none' && (
          <DashboardPage
            onOpenMaterial={openMaterial}
            onOpenScanner={openScanner}
            onQuickTransaction={handleQuickTransaction}
            onQuickLabel={handleQuickLabel}
            onGoTransaction={(type) => {
              if (pageAccess.transactions === 'none') return;
              setTxPresetType(type);
              navigateTab('transactions');
            }}
            onGoStockOpname={() => {
              if (pageAccess.transactions === 'none') return;
              setTxPresetType('OPNAME');
              navigateTab('transactions');
            }}
            onGoHandover={() => pageAccess.handover !== 'none' && navigateTab('handover')}
            onGoLabels={() => pageAccess.labels !== 'none' && navigateTab('labels')}
            onGoBinLoc={() => pageAccess.binloc !== 'none' && navigateTab('binloc')}
            onGoDatabase={() => pageAccess.database !== 'none' && navigateTab('database')}
            onGoProfile={() => pageAccess.profile !== 'none' && navigateTab('profile')}
          />
        )}

        {activeTab === 'binloc' && pageAccess.binloc !== 'none' && (
          <BinLocPage
            onOpenMaterial={openMaterial}
            onOpenRack={openRack}
            onOpenScanner={openScanner}
          />
        )}

        <Suspense fallback={<PageSkeleton />}>
          {activeTab === 'transactions' && pageAccess.transactions !== 'none' && (
            <TransactionsPage initialType={txPresetType} initialMaterialId={txPresetMaterialId} />
          )}

          {activeTab === 'handover' && pageAccess.handover !== 'none' && <HandoverPage />}

          {activeTab === 'labels' && pageAccess.labels !== 'none' && <LabelsPage initialMaterialId={labelPresetMaterialId} />}

          {activeTab === 'database' && pageAccess.database !== 'none' && <DatabasePage />}
        </Suspense>

        {activeTab === 'profile' && pageAccess.profile !== 'none' && <ProfilePage />}

        {activeTab === 'more' && pageAccess.more !== 'none' && (
          <MorePage
            onGoHandover={() => pageAccess.handover !== 'none' && navigateTab('handover')}
            onGoLabels={() => pageAccess.labels !== 'none' && navigateTab('labels')}
            onGoDatabase={() => pageAccess.database !== 'none' && navigateTab('database')}
            onGoProfile={() => pageAccess.profile !== 'none' && navigateTab('profile')}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={navigateTab}
        onOpenScan={openScanner}
        isGuest={role === 'guest'}
        pageAccess={pageAccess}
        userName={currentUser?.name}
        userRole={currentUser?.role}
      />

      <ScannerModal
        open={scannerOpen}
        onClose={closeScanner}
        onOpenMaterial={(id) => {
          setActiveTab('binloc');
          setScannerOpen(false);
          setActiveRackId(null);
          setActiveMaterialId(id);
          pushNavState({ tab: 'binloc', materialId: id });
        }}
        onOpenRack={(id) => {
          setActiveTab('binloc');
          setScannerOpen(false);
          setActiveMaterialId(null);
          setActiveRackId(id);
          pushNavState({ tab: 'binloc', rackId: id });
        }}
      />

      <MaterialDetailModal
        material={activeMaterial}
        onClose={closeMaterial}
        onQuickTransaction={handleQuickTransaction}
        onQuickLabel={handleQuickLabel}
        onSelectRack={openRack}
      />

      <RackDetailModal
        rack={activeRack}
        onClose={closeRack}
        onSelectMaterial={openMaterial}
      />

      {/* Tombol Sinkronisasi Global untuk Desktop (selalu tersedia di halaman manapun) */}
      <div className="no-print fixed bottom-5 right-6 z-40 hidden lg:flex">
        <button
          type="button"
          onClick={() => setSyncModalOpen(true)}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold shadow-lg transition hover:scale-[1.02] active:scale-95 ${
            pendingSyncCount > 0
              ? 'bg-amber-500 text-white ring-2 ring-amber-300/80'
              : isOnline && backendMode === 'cloudflare-d1'
                ? 'bg-[#0B5E3B] text-white'
                : 'bg-[#7A4B00] text-white'
          }`}
          title="Sinkronisasi & Antrean Transaksi Lokal"
        >
          <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>
            {pendingSyncCount > 0
              ? `Sinkronisasi (${pendingSyncCount} Lokal)`
              : isSyncing
                ? 'Menyinkronkan...'
                : 'Sinkronisasi D1'}
          </span>
        </button>
      </div>

      {/* Modal Sinkronisasi & Antrean Lokal Global */}
      {syncModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setSyncModalOpen(false)}
        >
          <div
            className="clay-card max-h-[85vh] w-full max-w-2xl overflow-y-auto p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0B5E3B]">
                  Sinkronisasi &amp; Antrean Lokal
                </h2>
                <p className="text-xs text-[#4C6B5D]">
                  Status:{' '}
                  <strong>
                    {isOnline && backendMode === 'cloudflare-d1'
                      ? 'Terhubung ke Cloudflare D1'
                      : isOnline
                        ? 'Online (Mode Lokal)'
                        : 'Offline'}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ClayButton
                  variant="white"
                  size="sm"
                  disabled={!isOnline || isSyncing}
                  onClick={() => void syncNow()}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Sinkron...' : 'Sinkronkan D1'}</span>
                </ClayButton>
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  aria-label="Tutup modal sinkronisasi"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B] hover:bg-[#D4EFE4]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <OfflineQueuePanel />
          </div>
        </div>
      )}

      <ForcePasswordModal />
    </div>
  );
};

export function App() {
  return (
    <InvoraProvider>
      <InvoraShell />
      <GooeyNotification />
    </InvoraProvider>
  );
}

export default App;
