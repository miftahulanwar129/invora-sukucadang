import React, { useState } from 'react';
import { ArrowLeft, Cloud, Eye, HardDrive, KeyRound, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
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

  const [resetMode, setResetMode] = useState<'none' | 'request' | 'verify'>('none');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [resetMaskedEmail, setResetMaskedEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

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

  const handleRequestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetIdentifier.trim()) {
      notify({ type: 'warning', title: 'NIK / Email Wajib Diisi', message: 'Masukkan NIK atau Email akun Anda.' });
      return;
    }
    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetIdentifier.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; maskedEmail?: string; message?: string };
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Kirim Kode', message: json.error || 'Tidak dapat mengirim kode reset.' });
        return;
      }
      setResetMaskedEmail(json.maskedEmail ?? '');
      setResetMode('verify');
      notify({ type: 'success', title: 'Kode Reset Terkirim', message: json.message || 'Cek kotak masuk email Anda.' });
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetNewPass !== resetConfirmPass) {
      notify({ type: 'warning', title: 'Konfirmasi Tidak Cocok', message: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: resetIdentifier.trim(),
          code: resetCode.trim(),
          newPassword: resetNewPass,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Reset Sandi', message: json.error || 'Kode verifikasi tidak valid.' });
        return;
      }
      notify({ type: 'success', title: 'Kata Sandi Direset', message: json.message || 'Silakan masuk dengan sandi baru.', prominent: true });
      setResetMode('none');
      setResetCode('');
      setResetNewPass('');
      setResetConfirmPass('');
      setPassword('');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#FFFFFF] px-4 py-8">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
        className="fixed right-4 top-4 z-30 flex h-11 items-center gap-2 rounded-2xl bg-[#E8F6F0] px-3.5 text-xs font-extrabold text-[#0B5E3B] shadow-sm transition-transform active:scale-95"
      >
        {theme === 'dark' ? <Sun aria-hidden="true" className="h-4 w-4 text-[#FFD180]" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
        {theme === 'dark' ? 'Terang' : 'Gelap'}
      </button>
      <div className="w-full max-w-4xl grid gap-5 lg:grid-cols-2 lg:items-center">
        {/* Hero Clay Dark Green */}
        <ClayCard variant="dark" padding="lg" className="space-y-4 text-center lg:text-left">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-white keep-light p-2 shadow-md lg:mx-0">
            <img
              src="/mayora-logo.png"
              alt="Logo Mayora"
              width={80}
              height={80}
              fetchPriority="high"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#A7D7C5]">
              Dellifood Sentosa Corpindo
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white">INVORA</h1>
            <p className="mt-1 text-xs font-medium text-[#D4EFE4]">
              Inventory Management System: Gudang Sparepart
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#E8F6F0]">
            {backendMode === 'cloudflare-d1' ? (
              <Cloud aria-hidden="true" className="h-3.5 w-3.5 text-[#A7D7C5]" />
            ) : (
              <HardDrive aria-hidden="true" className="h-3.5 w-3.5 text-[#A7D7C5]" />
            )}
            {backendMode === 'cloudflare-d1' ? 'Terhubung Cloudflare D1' : 'Mode Offline-Ready (Local Cache)'}
          </div>

          {import.meta.env.DEV && (
            <ClayCard variant="mint" padding="sm" className="space-y-2 text-left">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B5E3B]">
                <KeyRound aria-hidden="true" className="h-4 w-4" />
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

            {resetMode === 'none' && (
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

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setResetIdentifier(nik.trim());
                      setResetMode('request');
                    }}
                    className="text-xs font-extrabold text-[#0B5E3B] underline-offset-2 hover:underline"
                  >
                    Lupa Kata Sandi? Reset via Email
                  </button>
                </div>

                <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={loading}>
                  <KeyRound className="h-5 w-5" />
                  {loading ? 'Memeriksa...' : 'Masuk Akun'}
                </ClayButton>
              </form>
            )}

            {resetMode === 'request' && (
              <form onSubmit={handleRequestResetCode} className="space-y-3">
                <div className="rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs font-semibold text-[#0B5E3B]">
                  Masukkan NIK atau Email pemulihan Anda untuk menerima kode verifikasi 6 digit.
                </div>
                <ClayInput
                  label="NIK atau Email Terdaftar"
                  placeholder="Contoh: 300001 atau nama@perusahaan.com"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                />
                <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={resetBusy}>
                  <Mail className="h-4 w-4" />
                  {resetBusy ? 'Mengirim Kode...' : 'Kirim Kode Reset ke Email'}
                </ClayButton>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setResetMode('none')}
                    className="inline-flex items-center gap-1 font-bold text-[#4C6B5D] hover:text-[#0B5E3B]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke Login
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode('verify')}
                    className="font-bold text-[#0B5E3B] hover:underline"
                  >
                    Sudah punya kode?
                  </button>
                </div>
              </form>
            )}

            {resetMode === 'verify' && (
              <form onSubmit={handleConfirmResetPassword} className="space-y-3">
                <div className="rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs font-semibold text-[#0B5E3B]">
                  {resetMaskedEmail
                    ? `Kode 6 digit dikirim ke ${resetMaskedEmail} (berlaku 15 menit).`
                    : 'Masukkan kode 6 digit dari email dan kata sandi baru Anda.'}
                </div>
                <ClayInput
                  label="Kode Verifikasi (6 Digit)"
                  placeholder="Contoh: 123456"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                />
                <ClayPasswordInput
                  label="Kata Sandi Baru (Min. 8 Karakter, Huruf + Angka)"
                  placeholder="Contoh: Gudang2026"
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                />
                <ClayPasswordInput
                  label="Konfirmasi Kata Sandi Baru"
                  placeholder="Ulangi kata sandi baru"
                  value={resetConfirmPass}
                  onChange={(e) => setResetConfirmPass(e.target.value)}
                />
                <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={resetBusy}>
                  <KeyRound className="h-4 w-4" />
                  {resetBusy ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                </ClayButton>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setResetMode('request')}
                    className="inline-flex items-center gap-1 font-bold text-[#4C6B5D] hover:text-[#0B5E3B]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kirim Ulang Kode
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode('none')}
                    className="font-bold text-[#0B5E3B] hover:underline"
                  >
                    Kembali ke Login
                  </button>
                </div>
              </form>
            )}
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
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
              Masuk Sebagai Guest
            </ClayButton>
          </ClayCard>
        </div>
      </div>
    </main>
  );
};
