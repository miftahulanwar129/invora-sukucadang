import React, { useState } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { useInvora } from '../lib/store';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { ClayPasswordInput } from './clay/ClayPasswordInput';

export const ForcePasswordModal: React.FC = () => {
  const { currentUser, changeMyPassword, logoutToAuthScreen, notify, confirmAction } = useInvora();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  if (!currentUser || currentUser.must_change_password !== 1) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      notify({
        type: 'warning',
        title: 'Kata Sandi Lemah',
        message: 'Kata sandi baru minimal 8 karakter dan wajib mengandung huruf serta angka.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify({
        type: 'warning',
        title: 'Konfirmasi Tidak Cocok',
        message: 'Konfirmasi kata sandi baru tidak cocok.',
      });
      return;
    }

    const ok = await confirmAction({
      title: 'Konfirmasi Simpan Kata Sandi Baru',
      message: 'Apakah Anda yakin ingin mengaktifkan kata sandi baru ini?',
      confirmLabel: 'Ya, Simpan',
      danger: false,
    });
    if (!ok) return;

    setSaving(true);
    const res = await changeMyPassword(oldPassword, newPassword);
    setSaving(false);

    if (!res.ok) {
      notify({
        type: 'error',
        title: 'Gagal Memperbarui Sandi',
        message: res.error || 'Kata sandi lama salah atau tidak valid.',
      });
      return;
    }

    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    notify({
      type: 'success',
      title: 'Kata Sandi Diperbarui',
      message: 'Kata sandi pribadi Anda berhasil diaktifkan. Selamat bekerja!',
      prominent: true,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#072E1E]/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
    >
      <ClayCard className="w-full max-w-md space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF5D9] text-[#9A5200]">
            <ShieldAlert aria-hidden="true" className="h-6 w-6" />
          </div>
          <div>
            <h2 id="force-pwd-title" className="text-base font-extrabold text-[#0B5E3B]">
              Wajib Ganti Kata Sandi Awal
            </h2>
            <p className="mt-0.5 text-xs text-[#4C6B5D]">
              Halo <strong>{currentUser.name}</strong>, demi keamanan akun, silakan ganti kata sandi awal sebelum
              melanjutkan (min. 8 karakter, huruf + angka).
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <ClayPasswordInput
            label="Kata Sandi Awal / Saat Ini"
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

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <ClayButton variant="white" onClick={() => void logoutToAuthScreen()}>
              Keluar
            </ClayButton>
            <ClayButton type="submit" variant="primary" disabled={saving}>
              <KeyRound className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Sandi'}
            </ClayButton>
          </div>
        </form>
      </ClayCard>
    </div>
  );
};
