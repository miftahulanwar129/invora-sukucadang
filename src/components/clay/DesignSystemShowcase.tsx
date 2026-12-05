import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { ClayButton } from './ClayButton';
import { ClayCard } from './ClayCard';
import { ClayChip, StatusBadge } from './ClayChip';
import { ClayInput, ClaySelect } from './ClayInput';
import { PinModal } from './PinModal';

export const DesignSystemShowcase: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [pinOpen, setPinOpen] = useState(false);
  const [sampleChip, setSampleChip] = useState<'all' | 'mek' | 'elk'>('all');
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  const palette = [
    { name: 'Dark Green', hex: '#0B5E3B', role: 'Header, logo, judul, ikon aktif', text: '#FFFFFF' },
    { name: 'Green', hex: '#2E7D32', role: 'Tombol aksi utama, Scan, toggle', text: '#FFFFFF' },
    { name: 'Mint Green', hex: '#A7D7C5', role: 'Latar kartu pendukung, chip, tint clay', text: '#0B5E3B' },
    { name: 'Highlight White', hex: '#FFFFFF', role: 'Latar halaman & permukaan kartu', text: '#0B5E3B' },
    { name: 'Kuning Peringatan', hex: '#FFF5D9', role: 'Status stok menipis (selaras hijau)', text: '#7A4B00' },
    { name: 'Merah Kritis', hex: '#FDECEC', role: 'Status stok habis & error validasi', text: '#8B1A1A' },
  ];

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center gap-3">
        <ClayButton variant="white" onClick={onBack} className="px-3">
          <ArrowLeft className="h-5 w-5" />
          Kembali
        </ClayButton>
        <div>
          <h2 className="text-lg font-extrabold text-[#0B5E3B]">Design System Claymorphism</h2>
          <p className="text-xs text-[#4C6B5D]">Palet warna, komponen empuk, & target sentuh minimal 48px</p>
        </div>
      </div>

      <ClayCard className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">1. Palet Warna Wajib</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {palette.map((c) => (
            <div
              key={c.name}
              style={{ backgroundColor: c.hex, color: c.text }}
              className="rounded-2xl border border-[#A7D7C5]/60 p-3 shadow-sm"
            >
              <p className="text-xs font-extrabold">{c.name}</p>
              <p className="font-mono text-[11px] opacity-90">{c.hex}</p>
              <p className="mt-1 text-[11px] opacity-85">{c.role}</p>
            </div>
          ))}
        </div>
      </ClayCard>

      <ClayCard className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">2. Kartu & Status Clay</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <ClayCard variant="mint" padding="sm">
            <p className="text-sm font-extrabold">Kartu Mint Green</p>
            <p className="text-xs">Teks Dark Green #0B5E3B dengan sudut membulat 24px.</p>
          </ClayCard>
          <ClayCard variant="dark" padding="sm">
            <p className="text-sm font-extrabold text-white">Kartu Dark Green</p>
            <p className="text-xs text-[#D4EFE4]">Identitas utama header & ringkasan.</p>
          </ClayCard>
          <ClayCard variant="warn" padding="sm">
            <p className="text-sm font-extrabold">Kartu Peringatan (Stok Menipis)</p>
            <p className="text-xs">Kuning hangat harmonis dengan tema hijau.</p>
          </ClayCard>
          <ClayCard variant="danger" padding="sm">
            <p className="text-sm font-extrabold">Kartu Error / Stok Habis</p>
            <p className="text-xs">Merah tegas untuk stok kosong & validasi.</p>
          </ClayCard>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <StatusBadge status="aman" qty={20} unit="PCS" />
          <StatusBadge status="menipis" qty={3} unit="PCS" />
          <StatusBadge status="habis" qty={0} unit="KLG" />
        </div>
      </ClayCard>

      <ClayCard className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">3. Tombol Empuk & Chip</h3>
        <div className="flex flex-wrap gap-2.5">
          <ClayButton variant="primary">
            <CheckCircle2 className="h-5 w-5" />
            Tombol Utama
          </ClayButton>
          <ClayButton variant="dark">Tombol Dark Green</ClayButton>
          <ClayButton variant="mint">Tombol Mint</ClayButton>
          <ClayButton variant="white">Tombol Putih</ClayButton>
          <ClayButton variant="danger">Tombol Hapus</ClayButton>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <ClayChip active={sampleChip === 'all'} onClick={() => setSampleChip('all')}>
            Semua Jalur
          </ClayChip>
          <ClayChip active={sampleChip === 'mek'} onClick={() => setSampleChip('mek')}>
            Mekanikal
          </ClayChip>
          <ClayChip active={sampleChip === 'elk'} onClick={() => setSampleChip('elk')}>
            Elektrikal
          </ClayChip>
        </div>
      </ClayCard>

      <ClayCard className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">4. Input & Modal PIN Supervisor</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <ClayInput label="Contoh Input Clay" placeholder="Ketik kode atau nama barang..." />
          <ClaySelect label="Contoh Dropdown Clay">
            <option>SL-MEK — Jalur Mekanikal</option>
            <option>SL-ELK — Jalur Elektrikal</option>
          </ClaySelect>
        </div>
        <ClayButton variant="dark" onClick={() => setPinOpen(true)}>
          <ShieldAlert className="h-5 w-5" />
          Uji Modal PIN Supervisor (1234)
        </ClayButton>
        {pinMsg && <p className="text-xs font-bold text-[#2E7D32]">{pinMsg}</p>}
      </ClayCard>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={async (pin) => {
          if (pin === '1234') {
            setPinOpen(false);
            setPinMsg('PIN Supervisor berhasil diverifikasi!');
            return { ok: true };
          }
          return { ok: false, error: 'PIN demo adalah 1234.' };
        }}
      />
    </div>
  );
};
