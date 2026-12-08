import React, { useRef, useState } from 'react';
import { ArrowLeftRight, ClipboardCheck, Database, Home, LayoutGrid, MapPin, Moon, QrCode, Sun, Tag, UserCircle2 } from 'lucide-react';
import { useInvora } from '../../lib/store';
import type { PageKey, PagePermissions } from '../../types/invora';

export type NavTab = PageKey;

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenScan: () => void;
  isGuest: boolean;
  pageAccess: PagePermissions;
  userName?: string;
  userRole?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenScan,
  isGuest,
  pageAccess,
  userName,
  userRole,
}) => {
  const { theme, toggleTheme } = useInvora();
  const [sidebarScrolling, setSidebarScrolling] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);

  const handleSidebarScroll = () => {
    setSidebarScrolling(true);
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => setSidebarScrolling(false), 1100);
  };

  const allDesktopItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Beranda', icon: <Home className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'binloc', label: 'BIN Loc', icon: <MapPin className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'transactions', label: 'Transaksi', icon: <ArrowLeftRight className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'handover', label: 'Data Penyerahan', icon: <ClipboardCheck className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'labels', label: 'Label & QR', icon: <Tag className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'database', label: 'Database', icon: <Database className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'profile', label: isGuest ? 'Akun / Login' : 'Profil Saya', icon: <UserCircle2 className="h-5 w-5" strokeWidth={2.5} /> },
    { id: 'more', label: 'Lainnya', icon: <LayoutGrid className="h-5 w-5" strokeWidth={2.5} /> },
  ];
  const desktopItems = allDesktopItems.filter((item) => pageAccess[item.id] !== 'none');

  const mobileButton = (id: NavTab, label: string, icon: React.ReactNode) => {
    if (pageAccess[id] === 'none') return null;
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        className={`flex min-h-[44px] sm:min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 sm:py-1.5 transition-all active:scale-95 ${
          active ? 'bg-[#E8F6F0] text-[#0B5E3B]' : 'text-[#4C6B5D] hover:text-[#0B5E3B]'
        }`}
      >
        <span aria-hidden="true" className={active ? 'text-[#0B5E3B]' : 'text-[#4C6B5D]'}>{icon}</span>
        <span className={`text-[10px] sm:text-[11px] leading-tight ${active ? 'font-extrabold text-[#0B5E3B]' : 'font-semibold'}`}>
          {label}
        </span>
      </button>
    );
  };

  return (
    <>
      {/* Desktop / Tablet Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:p-4">
        <div className="clay-card flex h-full flex-col justify-between p-3.5">
          <div
            onScroll={handleSidebarScroll}
            className={`auto-fade-scroll space-y-3 overflow-y-auto pr-0.5 ${sidebarScrolling ? 'is-scrolling' : ''}`}
          >
            <div className="clay-card-dark space-y-2.5 p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white keep-light p-1 shadow-sm">
                  <img
                    src="/mayora-logo.png"
                    alt="Logo Mayora"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#A7D7C5]">
                    Dellifood Corpindo
                  </p>
                  <h1 className="text-lg font-extrabold leading-tight tracking-tight text-white">INVORA</h1>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-2">
                <span className="truncate text-[11px] font-bold text-[#E8F6F0]">
                  {isGuest ? 'Mode Guest' : userName ?? 'User'}
                </span>
                <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#A7D7C5]">
                  {isGuest ? 'READ-ONLY' : (userRole ?? 'STAFF').toUpperCase()}
                </span>
              </div>
            </div>

            <button type="button" onClick={onOpenScan} className="clay-btn clay-btn-primary w-full justify-center text-sm">
              <QrCode className="h-5 w-5" strokeWidth={2.5} />
              Scan Barcode / QR
            </button>

            <nav className="space-y-1 pt-0.5">
              {desktopItems.map((item) => {
                const active = activeTab === item.id;
                const isReadOnlyItem = !isGuest && pageAccess[item.id] === 'read';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-2xl px-3.5 text-left text-sm font-bold whitespace-nowrap transition-all active:scale-98 ${
                      active ? 'clay-btn-mint text-[#0B5E3B]' : 'text-[#4C6B5D] hover:bg-[#F5FBF8] hover:text-[#0B5E3B]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {isReadOnlyItem && (
                      <span
                        title="Akses Read Only"
                        className="shrink-0 rounded-md bg-[#FFF5D9] px-1.5 py-0.5 font-mono text-[9px] font-black text-[#7A4B00]"
                      >
                        RO
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              className="mt-3 flex min-h-[44px] w-full items-center justify-between rounded-2xl bg-[#E8F6F0] px-3.5 py-2 text-xs font-extrabold text-[#0B5E3B] transition-all active:scale-97"
            >
              <span className="flex items-center gap-2">
                {theme === 'dark' ? <Sun aria-hidden="true" className="h-4 w-4 text-[#FFD180]" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
                {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              </span>
              <span className="rounded-full bg-[#0B5E3B] px-2 py-0.5 text-[10px] font-bold text-white">
                {theme === 'dark' ? 'DARK' : 'LIGHT'}
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Navigation dengan tombol Scan besar di tengah */}
      <nav
        aria-label="Navigasi utama"
        className="no-print fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="clay-card mx-auto flex max-w-2xl items-center justify-between gap-1 px-2 py-1 sm:py-1.5">
          {mobileButton('home', 'Beranda', <Home className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />)}
          {mobileButton('binloc', 'BIN Loc', <MapPin className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />)}

          <div className="-mt-5 sm:-mt-7 flex flex-col items-center px-1">
            <button type="button" onClick={onOpenScan} aria-label="Scan Barcode atau QR" className="clay-scan-fab">
              <QrCode aria-hidden="true" className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.6} />
              <span className="text-[9px] sm:text-[10px] font-extrabold leading-none tracking-wide">SCAN</span>
            </button>
          </div>

          {mobileButton('transactions', 'Transaksi', <ArrowLeftRight className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />)}
          {mobileButton('more', 'Lainnya', <LayoutGrid className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />)}
        </div>
      </nav>
    </>
  );
};
