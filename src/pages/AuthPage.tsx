import React, { useState } from 'react';
import { Eye, KeyRound, Lock, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput } from '../components/clay/ClayInput';
import { ClayPasswordInput } from '../components/clay/ClayPasswordInput';
import { useInvora } from '../lib/store';

export const AuthPage: React.FC = () => {
  const { enterGuestMode, loginByNik, backendMode, theme, toggleTheme, notify, confirmAction } = useInvora();
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const res = await loginByNik(nik, password);
    setLoading(false);
    if (!res.ok) {
      notify({ type: 'error', title: 'Gagal Masuk', message: res.error || 'NIK atau kata sandi salah.' });
    } else {
      notify({ type: 'success', title: 'Selamat Datang', message: `Berhasil masuk dengan NIK ${nik}.` });
    }
  };

  const fillDemo = (demoNik: string, demoPass: string) => {
    setNik(demoNik);
    setPassword(demoPass);
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#FFFFFF] px-4 py-8">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
        className="fixed right-4 top-4 z-30 flex h-11 items-center gap-2 rounded-2xl bg-[#E8F6F0] px-3.5 text-xs font-extrabold text-[#0B5E3B] shadow-sm transition-transform active:scale-95"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4 text-[#FFD180]" /> : <Moon className="h-4 w-4" />}
        {theme === 'dark' ? 'Terang' : 'Gelap'}
      </button>
      <div className="w-full max-w-4xl grid gap-5 lg:grid-cols-2 lg:items-center">
        {/* Hero Clay Dark Green */}
        <ClayCard variant="dark" padding="lg" className="space-y-4 text-center lg:text-left">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-white keep-light p-2 shadow-md lg:mx-0">
            <img
              src="/mayora-logo.png"
              alt="Logo Mayora"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#A7D7C5]">
              Dellifood Sentosa Corpindo
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white">INVORA</h1>
            <p className="mt-1 text-xs font-medium text-[#D4EFE4]">
              Inventory Management System — Gudang Sparepart
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#E8F6F0]">
            <span className="h-2 w-2 rounded-full bg-[#A7D7C5]" />
            {backendMode === 'cloudflare-d1' ? 'Terhubung Cloudflare D1' : 'Mode Offline-Ready (Local Cache)'}
          </div>

          {import.meta.env.DEV && (
            <ClayCard variant="mint" padding="sm" className="space-y-2 text-left">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B5E3B]">
                <Sparkles className="h-4 w-4" />
                Akun Demo (Mode Development)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                <button
                  type="button"
                  onClick={() => fillDemo('100001', 'admin123')}
                  className="flex items-center justify-between rounded-2xl bg-white/85 px-3 py-2 text-left text-xs transition-transform active:scale-98"
                >
                  <div>
                    <p className="font-extrabold text-[#0B5E3B]">Admin Gudang</p>
                    <p className="font-mono text-[11px] text-[#4C6B5D]">NIK: 100001 • admin123</p>
                  </div>
                  <span className="rounded-full bg-[#0B5E3B] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    ADMIN
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('200001', 'pengawas123')}
                  className="flex items-center justify-between rounded-2xl bg-white/85 px-3 py-2 text-left text-xs transition-transform active:scale-98"
                >
                  <div>
                    <p className="font-extrabold text-[#0B5E3B]">Hendra Wijaya</p>
                    <p className="font-mono text-[11px] text-[#4C6B5D]">NIK: 200001 • pengawas123</p>
                  </div>
                  <span className="rounded-full bg-[#2E7D32] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    PENGAWAS
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('300001', 'operator123')}
                  className="flex items-center justify-between rounded-2xl bg-white/85 px-3 py-2 text-left text-xs transition-transform active:scale-98"
                >
                  <div>
                    <p className="font-extrabold text-[#0B5E3B]">Budi Santoso</p>
                    <p className="font-mono text-[11px] text-[#4C6B5D]">NIK: 300001 • operator123</p>
                  </div>
                  <span className="rounded-full bg-[#A7D7C5] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
                    OPERATOR
                  </span>
                </button>
              </div>
            </ClayCard>
          )}
        </ClayCard>

        <div className="space-y-4">
          {/* Form Login NIK & Password */}
          <ClayCard padding="lg" className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B5E3B]">Masuk dengan NIK</h2>
                <p className="text-xs text-[#4C6B5D]">Setiap pengguna memakai NIK & kata sandi pribadi</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]">
                <Lock className="h-5 w-5" />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <ClayInput
                id="login-nik"
                label="NIK (Nomor Induk Karyawan)"
                placeholder="Contoh: 100001 / 300001"
                autoComplete="username"
                value={nik}
                onChange={(e) => setNik(e.target.value)}
              />
              <ClayPasswordInput
                id="login-password"
                label="Kata Sandi"
                placeholder="Masukkan kata sandi"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={loading}>
                <KeyRound className="h-5 w-5" />
                {loading ? 'Memeriksa...' : 'Masuk Akun'}
              </ClayButton>
            </form>
          </ClayCard>

          {/* Pilihan Mode Guest */}
          <ClayCard padding="md" className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F6F0] text-[#0B5E3B]">
                <Eye className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0B5E3B]">Mode Guest (Tanpa Login)</h3>
                <p className="text-xs text-[#4C6B5D]">
                  Lihat rak, BIN Loc, cari/scan barang, dan cek stok per jalur (tanpa riwayat & database).
                </p>
              </div>
            </div>
            <ClayButton
              variant="white"
              fullWidth
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Masuk Sebagai Guest?',
                  message: 'Mode Guest hanya dapat melihat BIN Loc dan stok (tanpa transaksi, riwayat, & database). Lanjutkan?',
                  confirmLabel: 'Ya, Masuk Guest',
                  danger: false,
                });
                if (!ok) return;
                await enterGuestMode();
              }}
            >
              <ShieldCheck className="h-5 w-5" />
              Masuk Sebagai Guest
            </ClayButton>
          </ClayCard>
        </div>
      </div>
    </div>
  );
};
