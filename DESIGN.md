# DESIGN.md — INVORA GDSP WMS

## Identity & Character
- **Product**: INVORA GDSP — Warehouse Management System untuk operasional gudang, stok rak/StorLoc, bonan, mutasi, dan stock opname.
- **Personality**: Operasional, tegas, cepat dipindai di lapangan (mobile & tablet gudang), dengan sentuhan clay surface yang lembut namun kontras tinggi.
- **Dials**: `ENERGY 1` (tenang, fokus tugas) / `RHYTHM 2` (konsisten dengan pemisahan hierarki jelas) / `MOTION 1` (transisi singkat pada hover/active saja, tanpa animasi berulang).

## Color Palette
- **Primary Brand**: `#0B5E3B` (Deep Forest Green) — heading, tombol aksi utama, indikator aktif.
- **Secondary Brand**: `#2E7D32` (Leaf Green) — penekanan kode material dan angka stok positif.
- **Muted / Secondary Text**: `#4C6B5D` (Slate Green) — metadata, label pendukung, deskripsi.
- **Surface / Soft Mint**: `#F5FBF8` (panel dalam), `#E8F6F0` (highlight lembut), `#A7D7C5` (border halus).
- **Semantic Status**:
  - Warning / Read-only: `#FFF5D9` bg / `#7A4B00` text
  - Danger / Negative diff: `#FDECEC` bg / `#C62828` text
  - Info / Positive diff: `#E3F2FD` bg / `#0D47A1` text

## Typography
- **UI Sans**: system sans-serif stack dengan bobot `font-bold` / `font-extrabold` untuk judul & angka kunci agar mudah dibaca di pencahayaan gudang.
- **Monospace**: digunakan khusus untuk kode barang, kode rak, Plant, StorLoc, No Bonan, dan selisih angka.

## Radii & Surfaces
- Kartu utama (`ClayCard`): `rounded-3xl`
- Panel filter & item list: `rounded-2xl`
- Input & tombol: `rounded-xl` / `rounded-2xl`
- Status badge: `rounded-md` (hanya untuk status fungsional seperti jenis transaksi, bukan dekorasi).

## Responsive & Mobile Rules
- **Reflow 3-state**: 1 kolom pada mobile (`< 640px`), 2 kolom pada tablet (`sm:`), hingga 4 kolom pada desktop (`lg:`).
- **Tap Targets**: seluruh tombol, input, select, dan kontrol interaktif wajib minimal `44x44px` (`min-h-[44px]`).
- **Overflow**: nol horizontal overflow; seluruh grid child menggunakan `min-w-0`.
