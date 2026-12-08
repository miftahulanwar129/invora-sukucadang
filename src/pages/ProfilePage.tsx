import React, { useEffect, useState } from 'react';
import { KeyRound, LogOut, Mail, Shield, ShieldCheck, UserCircle2 } from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput } from '../components/clay/ClayInput';
import { ClayPasswordInput } from '../components/clay/ClayPasswordInput';
import { useInvora } from '../lib/store';

const ROLE_DESC: Record<string, string> = {
  admin: 'Akses penuh seluruh fitur termasuk Database User, ADJUST, Undo, dan Hapus Data.',
  pengawas: 'Akses penuh pengawasan termasuk Database User, ADJUST, Undo, dan Hapus Data.',
  operator: 'Akses transaksi harian, mutasi, return, label QR, dan Database (kecuali User, ADJUST, Undo, & Hapus).',
};

export const ProfilePage: React.FC = () => {
  const { currentUser, authToken, role, transactions, labels, backendMode, changeMyPassword, updateMyEmail, logoutToAuthScreen, notify, confirmAction } = useInvora();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [pinPassword, setPinPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [recoveryEmail, setRecoveryEmail] = useState(currentUser?.email ?? '');
  const [savingEmail, setSavingEmail] = useState(false);

  useEffect(() => {
    setRecoveryEmail(currentUser?.email ?? '');
  }, [currentUser?.email]);

  if (!currentUser || role === 'guest') {
    return (
      <ClayCard padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#E8F6F0] text-[#0B5E3B]">
          <UserCircle2 className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0B5E3B]">Mode Guest Aktif</h2>
        <p className="text-xs text-[#4C6B5D]">
          Anda belum login dengan NIK pribadi. Masuk untuk melihat profil, mengganti kata sandi, dan mencatat transaksi atas nama Anda.
        </p>
        <ClayButton variant="primary" fullWidth onClick={() => void logoutToAuthScreen()}>
          Masuk dengan NIK & Kata Sandi
        </ClayButton>
      </ClayCard>
    );
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const res = await updateMyEmail(recoveryEmail);
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Simpan Email', message: res.error || 'Tidak dapat menyimpan email.' });
        return;
      }
      setRecoveryEmail(res.email ?? '');
      notify({
        type: 'success',
        title: 'Email Pemulihan Tersimpan',
        message: res.email ? `Email pemulihan diset ke ${res.email}.` : 'Email pemulihan dikosongkan.',
        prominent: true,
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const myTxCount = transactions.filter((t) => t.operator_nik === currentUser.nik).length;
  const myLblCount = labels.filter((l) => l.operator_nik === currentUser.nik).length;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify({ type: 'warning', title: 'Konfirmasi Tidak Cocok', message: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    const ok = await confirmAction({
      title: 'Konfirmasi Ubah Kata Sandi',
      message: 'Apakah Anda yakin ingin mengubah kata sandi akun Anda? Sesi di perangkat lain akan otomatis keluar.',
      confirmLabel: 'Ya, Ubah Sandi',
      danger: false,
    });
    if (!ok) return;
    setSaving(true);
    const res = await changeMyPassword(oldPassword, newPassword);
    setSaving(false);
    if (!res.ok) {
      notify({ type: 'error', title: 'Gagal Ubah Sandi', message: res.error || 'Gagal mengganti kata sandi.' });
      return;
    }
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    notify({ type: 'success', title: 'Kata Sandi Diperbarui', message: 'Kata sandi Anda berhasil diperbarui.', prominent: true });
  };

  const isSupervisor = currentUser.role === 'admin' || currentUser.role === 'pengawas';

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin.trim())) {
      notify({ type: 'warning', title: 'Format PIN', message: 'PIN Supervisor harus 4 digit angka.' });
      return;
    }
    if (newPin !== confirmPin) {
      notify({ type: 'warning', title: 'Konfirmasi Tidak Cocok', message: 'Konfirmasi PIN baru tidak cocok.' });
      return;
    }
    const ok = await confirmAction({
      title: 'Konfirmasi Simpan PIN Supervisor',
      message: 'Apakah Anda yakin ingin memperbarui PIN Supervisor pribadi Anda?',
      confirmLabel: 'Ya, Simpan PIN',
      danger: false,
    });
    if (!ok) return;
    setSavingPin(true);
    try {
      const res = await fetch('/api/profile/pin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken && authToken !== 'cookie-session' ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ currentPassword: pinPassword, newPin: newPin.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        notify({ type: 'error', title: 'Gagal Simpan PIN', message: json.error || 'Tidak dapat memperbarui PIN.' });
        return;
      }
      setPinPassword('');
      setNewPin('');
      setConfirmPin('');
      notify({ type: 'success', title: 'PIN Supervisor Tersimpan', message: 'PIN pribadi Anda siap dipakai untuk rotasi & reset D1.', prominent: true });
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="lg" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-white/15 text-[#A7D7C5]">
            <UserCircle2 className="h-10 w-10" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#A7D7C5] px-3 py-0.5 font-mono text-xs font-extrabold text-[#0B5E3B]">
                NIK: {currentUser.nik}
              </span>
              <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-extrabold uppercase text-white">
                {currentUser.role}
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl font-extrabold text-white">{currentUser.name}</h1>
            <p className="text-xs text-[#D4EFE4]">
              Status koneksi: {backendMode === 'cloudflare-d1' ? 'Cloudflare D1 Online' : 'Cache Lokal'}
            </p>
          </div>
        </div>
        <ClayButton variant="danger" onClick={() => void logoutToAuthScreen()}>
          <LogOut className="h-4 w-4" />
          Keluar Akun
        </ClayButton>
      </ClayCard>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Ringkasan Hak Akses & Aktivitas */}
        <div className="space-y-4">
          <ClayCard variant="mint" className="space-y-2">
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              <Shield className="h-4 w-4" />
              Hak Akses Role ({currentUser.role.toUpperCase()})
            </p>
            <p className="text-xs font-semibold text-[#0B5E3B]">{ROLE_DESC[currentUser.role]}</p>
          </ClayCard>

          <div className="grid grid-cols-2 gap-3">
            <ClayCard padding="md" className="space-y-1">
              <p className="text-[11px] font-bold uppercase text-[#4C6B5D]">Transaksi Saya</p>
              <p className="text-3xl font-extrabold text-[#0B5E3B]">{myTxCount}</p>
              <p className="text-xs text-[#4C6B5D]">Tercatat dengan NIK {currentUser.nik}</p>
            </ClayCard>
            <ClayCard padding="md" className="space-y-1">
              <p className="text-[11px] font-bold uppercase text-[#4C6B5D]">Label QR Saya</p>
              <p className="text-3xl font-extrabold text-[#2E7D32]">{myLblCount}</p>
              <p className="text-xs text-[#4C6B5D]">Label material dicetak</p>
            </ClayCard>
          </div>
        </div>

        {/* Form Ubah Kata Sandi */}
        <ClayCard className="space-y-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#0B5E3B]" />
            <h2 className="text-base font-extrabold text-[#0B5E3B]">Ubah Kata Sandi Akun</h2>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <ClayPasswordInput
              label="Kata Sandi Lama"
              placeholder="Masukkan kata sandi saat ini"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
            />
            <ClayPasswordInput
              label="Kata Sandi Baru (Min. 8 Karakter, Huruf + Angka)"
              placeholder="Contoh: Gudang2026"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <ClayPasswordInput
              label="Konfirmasi Kata Sandi Baru"
              placeholder="Ulangi kata sandi baru"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            <ClayButton type="submit" variant="primary" fullWidth disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
            </ClayButton>
          </form>

          <form onSubmit={handleEmailSubmit} className="space-y-2.5 border-t border-[#A7D7C5]/60 pt-3.5">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#0B5E3B]" />
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                Email Pemulihan (Reset Password)
              </p>
            </div>
            <ClayInput
              type="email"
              placeholder="nama@perusahaan.com"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
            />
            <ClayButton type="submit" variant="mint" fullWidth disabled={savingEmail}>
              {savingEmail ? 'Menyimpan...' : 'Simpan Email Pemulihan'}
            </ClayButton>
          </form>
        </ClayCard>
      </div>

      {isSupervisor && (
        <ClayCard className="space-y-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B5E3B]" />
            <div>
              <h2 className="text-base font-extrabold text-[#0B5E3B]">PIN Supervisor Pribadi (4 Digit)</h2>
              <p className="text-xs text-[#4C6B5D]">
                Digunakan untuk konfirmasi rotasi dan reset database D1 (ALPA2–ALPA10).
              </p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="grid gap-3 sm:grid-cols-3">
            <ClayPasswordInput
              label="Kata Sandi Akun"
              placeholder="Konfirmasi sandi Anda"
              value={pinPassword}
              onChange={(e) => setPinPassword(e.target.value)}
            />
            <ClayInput
              label="PIN Baru (4 Digit)"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Contoh: 4829"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
            <ClayInput
              label="Ulangi PIN Baru"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Ulangi 4 digit"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
            <div className="sm:col-span-3">
              <ClayButton type="submit" variant="primary" fullWidth disabled={savingPin}>
                {savingPin ? 'Menyimpan PIN...' : 'Simpan PIN Supervisor'}
              </ClayButton>
            </div>
          </form>
        </ClayCard>
      )}
    </div>
  );
};
