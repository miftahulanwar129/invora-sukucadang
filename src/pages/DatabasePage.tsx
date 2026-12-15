import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckSquare,
  Database,
  Download,
  FolderTree,
  Layers,
  Lock,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput, ClaySelect } from '../components/clay/ClayInput';
import { ClayPasswordInput } from '../components/clay/ClayPasswordInput';
import { useInvora } from '../lib/store';
import {
  DEFAULT_STAFF_PAGES,
  normalizePagePermissions,
  PAGE_ACCESS_LABELS,
  PAGE_PERMISSION_LABELS,
  RACK_LEVELS,
  type PageAccessLevel,
  type PageKey,
  type PagePermissions,
  type StaffRole,
} from '../types/invora';

type DbTab = 'materials' | 'racks' | 'plants' | 'storlocs' | 'categories' | 'departments' | 'users';

const STORLOC_PALETTE = ['#0B5E3B', '#2E7D32', '#0288D1', '#D9822B', '#8E24AA', '#C62828', '#00897B', '#455A64'];

const parseLimitInput = (raw: unknown): number | null => {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const num = Number(s);
  return Number.isFinite(num) ? Math.floor(num) : null;
};

export const DatabasePage: React.FC = () => {
  const {
    currentUser,
    permissions,
    materials,
    racks,
    plants,
    storlocs,
    categories,
    departments,
    users,
    addMaterial,
    updateMaterial,
    importMaterials,
    deleteMaterial,
    addRack,
    updateRack,
    importRacks,
    deleteRack,
    addPlant,
    updatePlant,
    importPlants,
    deletePlant,
    addStorloc,
    updateStorloc,
    importStorlocs,
    deleteStorloc,
    addCategory,
    updateCategory,
    importCategories,
    deleteCategory,
    addDepartment,
    updateDepartment,
    importDepartments,
    deleteDepartment,
    addUser,
    updateUser,
    importUsers,
    deleteUser,
    bulkDeleteDatabase,
    notify,
    confirmAction,
    logoutToAuthScreen,
  } = useInvora();

  const [tab, setTab] = useState<DbTab>('materials');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStorloc, setFilterStorloc] = useState('all');
  const [dbSort, setDbSort] = useState<'primary-asc' | 'primary-desc' | 'secondary-asc' | 'secondary-desc'>('primary-asc');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    label: string;
    run: () => Promise<{ ok: boolean; error?: string }>;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Master Barang
  const [matCode, setMatCode] = useState('');
  const [matName, setMatName] = useState('');
  const [matUnit, setMatUnit] = useState('PCS');
  const [matAliases, setMatAliases] = useState('');
  const [matCatId, setMatCatId] = useState('');
  const [matMin, setMatMin] = useState('');
  const [matMax, setMatMax] = useState('');

  // Master Rak
  const [rackName, setRackName] = useState('');
  const [rackLevel, setRackLevel] = useState<string>(RACK_LEVELS[0]);

  // Master Plant
  const [plantCode, setPlantCode] = useState('');
  const [plantName, setPlantName] = useState('');
  const [plantColor, setPlantColor] = useState('#0B5E3B');

  // Master StorLoc
  const [slCode, setSlCode] = useState('');
  const [slName, setSlName] = useState('');
  const [slColor, setSlColor] = useState('#2E7D32');

  // Master Kategori
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#0B5E3B');
  const [catSkuQuery, setCatSkuQuery] = useState('');
  const [catSelectedSkus, setCatSelectedSkus] = useState<Record<string, { min: string; max: string }>>({});
  const [catMissingSkus, setCatMissingSkus] = useState<Array<{ code: string; min: string; max: string }>>([]);

  // Master Departement
  const [deptName, setDeptName] = useState('');

  // Database User (Admin & Pengawas)
  const [userNik, setUserNik] = useState('');
  const [userName, setUserName] = useState('');
  const [userRole, setUserRole] = useState<StaffRole>('operator');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userPages, setUserPages] = useState<PagePermissions>({ ...DEFAULT_STAFF_PAGES });
  const [formModalOpen, setFormModalOpen] = useState(false);

  useEffect(() => {
    if (editingId) setFormModalOpen(true);
  }, [editingId]);

  useEffect(() => {
    if (!formModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingId(null);
        setFormModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [formModalOpen]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) setConfirmDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete, deleting]);

  useEffect(() => {
    if (!feedback) return;
    notify({
      type: feedback.ok ? 'success' : 'error',
      title: feedback.ok ? 'Berhasil' : 'Perhatian',
      message: feedback.msg,
      prominent: true,
    });
  }, [feedback, notify]);

  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const resetForms = () => {
    setEditingId(null);
    setFormModalOpen(false);
    setMatCode('');
    setMatName('');
    setMatUnit('PCS');
    setMatAliases('');
    setMatCatId('');
    setMatMin('');
    setMatMax('');

    setRackName('');
    setRackLevel(RACK_LEVELS[0]);

    setPlantCode('');
    setPlantName('');
    setPlantColor('#0B5E3B');

    setSlCode('');
    setSlName('');
    setSlColor('#2E7D32');

    setCatName('');
    setCatColor('#0B5E3B');
    setCatSkuQuery('');
    setCatSelectedSkus({});
    setCatMissingSkus([]);
    setDeptName('');

    setUserNik('');
    setUserName('');
    setUserRole('operator');
    setUserEmail('');
    setUserPassword('');
    setUserPages({ ...DEFAULT_STAFF_PAGES });
  };

  if (!permissions.canAccessDatabase) {
    return (
      <ClayCard padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#FFF5D9] text-[#7A4B00]">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0B5E3B]">Database Terkunci untuk Guest</h2>
        <p className="text-xs text-[#4C6B5D]">
          Mode Guest tidak memiliki akses ke halaman Database. Silakan masuk dengan NIK Anda.
        </p>
        <ClayButton variant="primary" fullWidth onClick={() => void logoutToAuthScreen()}>
          Masuk Akun
        </ClayButton>
      </ClayCard>
    );
  }

  const tabs: { id: DbTab; label: string; icon: React.ReactNode; hidden?: boolean }[] = [
    { id: 'materials', label: 'Barang', icon: <Package className="h-4 w-4" /> },
    { id: 'racks', label: 'Rak', icon: <Layers className="h-4 w-4" /> },
    { id: 'plants', label: 'Plant', icon: <Building2 className="h-4 w-4" /> },
    { id: 'storlocs', label: 'StorLoc', icon: <MapPin className="h-4 w-4" /> },
    { id: 'categories', label: 'Kategori', icon: <FolderTree className="h-4 w-4" /> },
    { id: 'departments', label: 'Departement', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'users', label: 'User', icon: <Users className="h-4 w-4" />, hidden: !permissions.canAccessUserDatabase },
  ];

  const generatedRackCode = rackName.trim() ? `${rackName.trim()}${rackLevel.replace(/\D+/g, '')}` : '';

  const handleDownloadTemplate = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Unduh Template Excel',
      message: `Unduh file template Excel untuk tabel ${tab}?`,
      confirmLabel: 'Ya, Unduh',
      danger: false,
    });
    if (!ok) return;
    const XLSX = await import('xlsx');
    let sampleRows: Record<string, unknown>[] = [];
    if (tab === 'materials') {
      sampleRows = [
        {
          code: 'SP-CONTOH-01',
          name: 'Bearing SKF 6304',
          unit: 'PCS',
          aliases: 'laher 6304,bearing',
          category_id: categories[0]?.id ?? 'cat-1',
          min_stock: 5,
          max_stock: 50,
        },
      ];
    } else if (tab === 'racks') {
      sampleRows = [{ rack_name: 'E', level: 'Level 1' }];
    } else if (tab === 'plants') {
      sampleRows = [{ code: 'P103', name: 'Plant Cikarang 3', color: '#0288D1' }];
    } else if (tab === 'storlocs') {
      sampleRows = [{ code: 'SL-UTL', name: 'Jalur Utility', color: '#0288D1' }];
    } else if (tab === 'categories') {
      sampleRows = [{ name: 'Peralatan Bengkel', color: '#0288D1' }];
    } else if (tab === 'departments') {
      sampleRows = [{ name: 'Maintenance Utilitas' }];
    } else if (tab === 'users') {
      sampleRows = [{ nik: '300009', name: 'Andi Wijaya', role: 'operator', password: 'operator123' }];
    }

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tab);
    XLSX.writeFile(wb, `template-invora-${tab}.xlsx`);
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);

    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rows.length === 0) {
        setFeedback({ ok: false, msg: 'File Excel kosong.' });
        return;
      }

      const ok = await confirmAction({
        title: 'Konfirmasi Import Excel',
        message: `Import ${rows.length} baris data dari "${file.name}" ke tabel ${tab}?`,
        confirmLabel: 'Ya, Import',
        danger: false,
      });
      if (!ok) return;

      let res: { ok: boolean; inserted?: number; skipped?: number; error?: string } = { ok: false };
      if (tab === 'materials') {
        res = await importMaterials(
          rows.map((r) => ({
            code: String(r.code ?? r.kode_barang ?? r.Kode ?? ''),
            name: String(r.name ?? r.nama_barang ?? r.Nama ?? ''),
            unit: String(r.unit ?? r.satuan ?? r.Satuan ?? 'PCS'),
            aliases: String(r.aliases ?? '').split(',').map((s) => s.trim()).filter(Boolean),
            category_id: String(r.category_id ?? '').trim(),
            min_stock: parseLimitInput(r.min_stock ?? r.stok_min),
            max_stock: parseLimitInput(r.max_stock ?? r.stok_max),
          }))
        );
      } else if (tab === 'racks') {
        res = await importRacks(
          rows.map((r) => ({
            rack_name: String(r.rack_name ?? r.nama_rak ?? r.NamaRak ?? ''),
            level: String(r.level ?? r.Level ?? 'Level 1'),
          }))
        );
      } else if (tab === 'plants') {
        res = await importPlants(
          rows.map((r) => ({
            code: String(r.code ?? r.kode_plant ?? r.KodePlant ?? ''),
            name: String(r.name ?? r.nama_plant ?? r.NamaPlant ?? ''),
            color: String(r.color ?? r.warna ?? r.Warna ?? '#0B5E3B'),
          }))
        );
      } else if (tab === 'storlocs') {
        res = await importStorlocs(
          rows.map((r) => ({
            code: String(r.code ?? r.kode_storloc ?? r.KodeStorloc ?? ''),
            name: String(r.name ?? r.nama_storloc ?? r.NamaStorloc ?? ''),
            color: String(r.color ?? r.warna ?? r.Warna ?? '#2E7D32'),
          }))
        );
      } else if (tab === 'categories') {
        const catRows = rows.map((r) => ({
          name: String(r.name ?? r.nama_kategori ?? r.NamaKategori ?? ''),
          color: String(r.color ?? r.warna ?? r.Warna ?? '#0B5E3B'),
          codes: String(
            r.kode_barang ?? r.KodeBarang ?? r.material_codes ?? r.kode ?? r.Kode ?? ''
          ),
        }));
        res = await importCategories(
          catRows.map(({ name, color }) => ({ name, color }))
        );
        if (res.ok) {
          for (const row of catRows) {
            const targetCat = categories.find(
              (c) => c.name.trim().toLowerCase() === row.name.trim().toLowerCase()
            );
            const codes = row.codes
              .split(/[,;\n]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (targetCat && codes.length > 0) {
              for (const code of codes) {
                const mat = materials.find((m) => m.code.toLowerCase() === code.toLowerCase());
                if (mat && mat.category_id !== targetCat.id) {
                  await updateMaterial(mat.id, { category_id: targetCat.id });
                }
              }
            }
          }
        }
      } else if (tab === 'departments') {
        res = await importDepartments(
          rows.map((r) => ({
            name: String(r.name ?? r.nama_departement ?? r.NamaDepartement ?? ''),
          }))
        );
      } else if (tab === 'users') {
        res = await importUsers(
          rows.map((r) => ({
            nik: String(r.nik ?? r.NIK ?? ''),
            name: String(r.name ?? r.nama ?? r.Nama ?? ''),
            role: String(r.role ?? r.Role ?? 'operator'),
            password: String(r.password ?? r.Password ?? 'operator123'),
          }))
        );
      }

      if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Import Excel gagal.' });
      else {
        setFeedback({
          ok: true,
          msg: `Import Excel selesai: ${res.inserted ?? 0} data berhasil masuk, ${res.skipped ?? 0} dilewati.`,
        });
      }
    } catch {
      setFeedback({ ok: false, msg: 'Gagal membaca file Excel. Pastikan format .xlsx / .xls / .csv valid.' });
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    const res = await confirmDelete.run();
    setDeleting(false);
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error || `Gagal menghapus ${confirmDelete.label}.` });
    } else {
      if (editingId) resetForms();
      setFeedback({ ok: true, msg: `${confirmDelete.label} berhasil dihapus.` });
    }
    setConfirmDelete(null);
  };

  const q = search.trim().toLowerCase();
  const activeDbFilterCount = tab === 'materials' && filterCategory !== 'all' ? 1 : 0;
  const dbCollator = useMemo(() => new Intl.Collator('id', { numeric: true, sensitivity: 'base' }), []);
  const sortDbItems = <T,>(items: T[], getPrimary: (item: T) => string, getSecondary: (item: T) => string): T[] =>
    [...items].sort((a, b) => {
      if (dbSort === 'primary-asc') return dbCollator.compare(getPrimary(a), getPrimary(b));
      if (dbSort === 'primary-desc') return dbCollator.compare(getPrimary(b), getPrimary(a));
      if (dbSort === 'secondary-asc') return dbCollator.compare(getSecondary(a), getSecondary(b));
      return dbCollator.compare(getSecondary(b), getSecondary(a));
    });
  const dbSortLabels = useMemo(() => {
    if (tab === 'racks') {
      return {
        pAsc: 'Urut: Kode Rak (A-Z)',
        pDesc: 'Urut: Kode Rak (Z-A)',
        sAsc: 'Urut: Level (1-6)',
        sDesc: 'Urut: Level (6-1)',
      };
    }
    if (tab === 'categories' || tab === 'departments') {
      return {
        pAsc: 'Urut: Nama (A-Z)',
        pDesc: 'Urut: Nama (Z-A)',
        sAsc: 'Urut: ID (A-Z)',
        sDesc: 'Urut: ID (Z-A)',
      };
    }
    if (tab === 'users') {
      return {
        pAsc: 'Urut: NIK (A-Z)',
        pDesc: 'Urut: NIK (Z-A)',
        sAsc: 'Urut: Nama (A-Z)',
        sDesc: 'Urut: Nama (Z-A)',
      };
    }
    return {
      pAsc: 'Urut: Kode (A-Z)',
      pDesc: 'Urut: Kode (Z-A)',
      sAsc: 'Urut: Nama (A-Z)',
      sDesc: 'Urut: Nama (Z-A)',
    };
  }, [tab]);

  const visibleDeletableIds = useMemo(() => {
    if (tab === 'materials') {
      return materials
        .filter((m) => {
          if (filterCategory !== 'all' && m.category_id !== filterCategory) return false;
          return !q || m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
        })
        .map((m) => m.id);
    }
    if (tab === 'racks') {
      return racks
        .filter((r) => {
          return !q || r.code.toLowerCase().includes(q) || r.rack_name.toLowerCase().includes(q);
        })
        .map((r) => r.id);
    }
    if (tab === 'plants') {
      return plants
        .filter((p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
        .map((p) => p.code);
    }
    if (tab === 'storlocs') {
      return storlocs
        .filter((s) => !q || s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
        .map((s) => s.id);
    }
    if (tab === 'categories') {
      return categories
        .filter((c) => !q || c.name.toLowerCase().includes(q))
        .map((c) => c.id);
    }
    if (tab === 'departments') {
      return departments
        .filter((d) => !q || d.name.toLowerCase().includes(q))
        .map((d) => d.id);
    }
    return users
      .filter((u) => (!q || u.nik.toLowerCase().includes(q) || u.name.toLowerCase().includes(q)) && u.nik !== currentUser?.nik)
      .map((u) => u.nik);
  }, [categories, currentUser?.nik, departments, filterCategory, filterStorloc, materials, plants, q, racks, storlocs, tab, users]);

  const allVisibleSelected =
    visibleDeletableIds.length > 0 && visibleDeletableIds.every((id) => selectedIds.includes(id));

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleDeletableIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleDeletableIds])));
    }
  };

  const renderSelectBox = (id: string, label: string, disabled = false) => {
    if (!permissions.canDelete) return null;
    const checked = selectedIds.includes(id);
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => toggleSelectId(id)}
        aria-label={`Tandai ${label}`}
        aria-pressed={checked}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all ${
          disabled
            ? 'cursor-not-allowed bg-gray-100 text-gray-300'
            : checked
              ? 'bg-[#2E7D32] text-white shadow-xs'
              : 'bg-white text-[#0B5E3B] border border-[#A7D7C5]'
        }`}
      >
        {checked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <Database className="h-6 w-6 text-[#A7D7C5]" />
            Database Master INVORA
          </h1>
          <p className="text-xs text-[#D4EFE4]">
            Tambah, Edit, Hapus & Import Excel untuk Barang, Rak (6 Level), Plant, StorLoc, Kategori, Departement
            {permissions.canAccessUserDatabase ? ', & User' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!permissions.canEditDatabase && (
            <span className="inline-flex items-center rounded-full bg-[#FFF5D9] px-3 py-1.5 text-xs font-extrabold text-[#7A4B00]">
              Mode Read Only
            </span>
          )}
          <ClayButton variant="white" onClick={() => void handleDownloadTemplate()} className="px-3 text-xs">
            <Download className="h-4 w-4" />
            Template Excel
          </ClayButton>
          {permissions.canEditDatabase && (
            <>
              <ClayButton variant="mint" onClick={() => fileInputRef.current?.click()} className="px-3 text-xs">
                <Upload className="h-4 w-4" />
                Import Excel
              </ClayButton>
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelImport} className="hidden" />
            </>
          )}
        </div>
      </ClayCard>

      {/* Tab Master Data */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {tabs
          .filter((t) => !t.hidden)
          .map((t) => (
            <ClayButton
              key={t.id}
              variant={tab === t.id ? 'primary' : 'white'}
              onClick={() => {
                setTab(t.id);
                setFeedback(null);
                setSearch('');
                setFilterOpen(false);
                setFilterCategory('all');
                setFilterStorloc('all');
                setSelectedIds([]);
                resetForms();
              }}
              className="px-2 text-xs"
            >
              {t.icon}
              {t.label}
            </ClayButton>
          ))}
      </div>

      {/* Notifikasi simpan & peringatan tampil via Gooey Drop global */}

      {/* Modal Tambah / Edit Data (dibuka dari Tombol Floating + Tambah atau tombol Edit) */}
      {formModalOpen && permissions.canEditDatabase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#072E1E]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <ClayCard className="max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                  {editingId ? 'Edit' : 'Tambah'} Data {tabs.find((t) => t.id === tab)?.label}
                </h2>
                {editingId && (
                  <span className="mt-1 inline-block rounded-full bg-[#FFF5D9] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A4B00]">
                    Mode Edit Aktif
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={resetForms}
                aria-label="Tutup form"
                className="flex items-center gap-1 rounded-full bg-[#E8F6F0] px-3 py-1.5 text-xs font-extrabold text-[#0B5E3B]"
              >
                <X className="h-3.5 w-3.5" />
                Tutup
              </button>
            </div>

          {tab === 'materials' && (
            <form
              className="space-y-2.5"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update Barang' : 'Konfirmasi Tambah Barang',
                  message: editingId
                    ? `Simpan perubahan data barang "${matCode || matName}"?`
                    : `Tambahkan barang baru "${matCode || matName}" ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const payload = {
                  code: matCode,
                  name: matName,
                  unit: matUnit,
                  aliases: matAliases.split(',').map((s) => s.trim()).filter(Boolean),
                  category_id: matCatId,
                  min_stock: parseLimitInput(matMin),
                  max_stock: parseLimitInput(matMax),
                };
                const res = editingId ? await updateMaterial(editingId, payload) : await addMaterial(payload);
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan barang.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({ ok: true, msg: wasEdit ? 'Master Barang berhasil diperbarui.' : 'Master Barang berhasil ditambahkan.' });
                }
              }}
            >
              <ClayInput label="Kode Barang (Unik)" placeholder="Mis: SP-BRG-6305" value={matCode} onChange={(e) => setMatCode(e.target.value)} />
              <ClayInput label="Nama Barang" placeholder="Mis: Ball Bearing SKF 6305" value={matName} onChange={(e) => setMatName(e.target.value)} />
              <ClayInput label="Satuan" placeholder="PCS / UNIT / KLG" value={matUnit} onChange={(e) => setMatUnit(e.target.value)} />
              <div className="grid grid-cols-2 gap-2.5">
                <ClayInput
                  label="Stok Minimum (Kondisional)"
                  type="number"
                  min={0}
                  placeholder="Kosongkan jika opsional"
                  value={matMin}
                  onChange={(e) => setMatMin(e.target.value)}
                />
                <ClayInput
                  label="Stok Maksimal (Kondisional)"
                  type="number"
                  min={0}
                  placeholder="Kosongkan jika opsional"
                  value={matMax}
                  onChange={(e) => setMatMax(e.target.value)}
                />
              </div>
              <ClaySelect label="Kategori (Opsional)" value={matCatId} onChange={(e) => setMatCatId(e.target.value)}>
                <option value="">-- Tanpa Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </ClaySelect>
              <ClayInput label="Alias Pencarian (Opsional)" placeholder="laher, klaher" value={matAliases} onChange={(e) => setMatAliases(e.target.value)} />
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan Barang' : 'Simpan Barang'}
              </ClayButton>
            </form>
          )}

          {tab === 'racks' && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update Rak' : 'Konfirmasi Tambah Rak',
                  message: editingId
                    ? `Simpan perubahan data Rak "${rackName}" (${rackLevel})?`
                    : `Tambahkan Rak baru "${rackName}" (${rackLevel}) ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const payload = { rack_name: rackName, level: rackLevel };
                const res = editingId ? await updateRack(editingId, payload) : await addRack(payload);
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan rak.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({
                    ok: true,
                    msg: wasEdit ? `Rak "${generatedRackCode}" berhasil diperbarui.` : `Rak "${generatedRackCode}" & QR Rak berhasil dibuat.`,
                  });
                }
              }}
            >
              <ClayInput
                label="Nama Rak"
                placeholder="Mis: A (untuk menghasilkan A1 di Level 1)"
                value={rackName}
                onChange={(e) => setRackName(e.target.value)}
              />
              <ClaySelect label="Level Rak (6 Level)" value={rackLevel} onChange={(e) => setRackLevel(e.target.value)}>
                {RACK_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </ClaySelect>
              <div className="rounded-2xl bg-[#E8F6F0] p-3 text-xs text-[#0B5E3B]">
                <p className="font-bold uppercase text-[#4C6B5D]">Kode Rak Otomatis (Contoh: A1 = Rak A, Level 1)</p>
                <p className="mt-0.5 font-mono text-sm font-extrabold">
                  {generatedRackCode || 'Isi Nama Rak untuk melihat preview kode'}
                </p>
              </div>
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan Rak' : 'Simpan Master Rak'}
              </ClayButton>
            </form>
          )}

          {tab === 'plants' && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update Plant' : 'Konfirmasi Tambah Plant',
                  message: editingId
                    ? `Simpan perubahan Plant "${plantCode}" (${plantName})?`
                    : `Tambahkan Plant baru "${plantCode}" (${plantName}) ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const res = editingId
                  ? await updatePlant(editingId, { code: plantCode, name: plantName, color: plantColor })
                  : await addPlant({ code: plantCode, name: plantName, color: plantColor });
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan Plant.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({ ok: true, msg: wasEdit ? 'Master Plant berhasil diperbarui.' : 'Master Plant berhasil ditambahkan.' });
                }
              }}
            >
              <ClayInput
                label="Kode Plant (Input Manual, Primary Key Unik)"
                placeholder="Mis: P103"
                value={plantCode}
                onChange={(e) => setPlantCode(e.target.value)}
              />
              <ClayInput
                label="Nama Plant"
                placeholder="Mis: Plant Cikarang 3"
                value={plantName}
                onChange={(e) => setPlantName(e.target.value)}
              />
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
                  Warna Titik Plant (Kode Hex atau Palet Warna)
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Pilih warna Plant"
                    value={/^#[0-9a-fA-F]{6}$/.test(plantColor) ? plantColor : '#0B5E3B'}
                    onChange={(e) => setPlantColor(e.target.value.toUpperCase())}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-2xl border border-[#A7D7C5] bg-white p-1"
                  />
                  <ClayInput
                    placeholder="#0B5E3B"
                    value={plantColor}
                    onChange={(e) => setPlantColor(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {STORLOC_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setPlantColor(hex)}
                      aria-label={`Pilih warna Plant ${hex}`}
                      className={`h-11 w-11 rounded-xl border-2 transition-transform active:scale-95 ${
                        plantColor.toUpperCase() === hex ? 'scale-110 border-[#0B5E3B] ring-2 ring-[#A7D7C5]' : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan Plant' : 'Simpan Plant'}
              </ClayButton>
            </form>
          )}

          {tab === 'storlocs' && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update StorLoc' : 'Konfirmasi Tambah StorLoc',
                  message: editingId
                    ? `Simpan perubahan StorLoc "${slCode}" (${slName})?`
                    : `Tambahkan StorLoc baru "${slCode}" (${slName}) ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const payload = { code: slCode, name: slName, color: slColor };
                const res = editingId ? await updateStorloc(editingId, payload) : await addStorloc(payload);
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan StorLoc.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({
                    ok: true,
                    msg: wasEdit ? 'Master StorLoc berhasil diperbarui.' : 'Master StorLoc (ID otomatis) berhasil ditambahkan.',
                  });
                }
              }}
            >
              <div className="rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs font-bold text-[#0B5E3B]">
                {editingId ? `Mengedit StorLoc ID: ${editingId}` : 'ID StorLoc dibuat otomatis oleh sistem (unik).'}
              </div>
              <ClayInput
                label="Kode StorLoc (Input Manual, Tidak Boleh Sama)"
                placeholder="Mis: SL-UTL"
                value={slCode}
                onChange={(e) => setSlCode(e.target.value)}
              />
              <ClayInput
                label="Nama StorLoc"
                placeholder="Mis: Jalur Utility"
                value={slName}
                onChange={(e) => setSlName(e.target.value)}
              />
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
                  Warna StorLoc (Kode Hex atau Palet Warna)
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Pilih warna StorLoc"
                    value={/^#[0-9a-fA-F]{6}$/.test(slColor) ? slColor : '#2E7D32'}
                    onChange={(e) => setSlColor(e.target.value.toUpperCase())}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-2xl border border-[#A7D7C5] bg-white p-1"
                  />
                  <ClayInput
                    placeholder="#2E7D32"
                    value={slColor}
                    onChange={(e) => setSlColor(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {STORLOC_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSlColor(hex)}
                      aria-label={`Pilih warna ${hex}`}
                      className={`h-11 w-11 rounded-xl border-2 transition-transform active:scale-95 ${
                        slColor.toUpperCase() === hex ? 'scale-110 border-[#0B5E3B] ring-2 ring-[#A7D7C5]' : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan StorLoc' : 'Simpan StorLoc'}
              </ClayButton>
            </form>
          )}

          {tab === 'categories' && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update Kategori' : 'Konfirmasi Tambah Kategori',
                  message: editingId
                    ? `Simpan perubahan Kategori "${catName}"?`
                    : `Tambahkan Kategori baru "${catName}" ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const res = editingId
                  ? await updateCategory(editingId, catName, catColor)
                  : await addCategory(catName, catColor);
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan Kategori.' });
                else {
                  const wasEdit = Boolean(editingId);
                  const targetCatId =
                    editingId ??
                    categories.find((c) => c.name.trim().toLowerCase() === catName.trim().toLowerCase())?.id;
                  if (targetCatId) {
                    for (const [matId, limits] of Object.entries(catSelectedSkus)) {
                      const mat = materials.find((x) => x.id === matId);
                      if (!mat) continue;
                      await updateMaterial(matId, {
                        code: mat.code,
                        name: mat.name,
                        unit: mat.unit,
                        aliases: mat.aliases ?? [],
                        category_id: targetCatId,
                        plant_code: mat.plant_code,
                        default_storloc_id: mat.default_storloc_id,
                        min_stock: parseLimitInput(limits.min),
                        max_stock: parseLimitInput(limits.max),
                      });
                    }
                    for (const m of materials) {
                      if (m.category_id === targetCatId && !catSelectedSkus[m.id]) {
                        await updateMaterial(m.id, {
                          code: m.code,
                          name: m.name,
                          unit: m.unit,
                          aliases: m.aliases ?? [],
                          category_id: '',
                          plant_code: m.plant_code,
                          default_storloc_id: m.default_storloc_id,
                          min_stock: m.min_stock ?? null,
                          max_stock: m.max_stock ?? null,
                        });
                      }
                    }
                  }
                  resetForms();
                  setFeedback({
                    ok: true,
                    msg: wasEdit ? 'Master Kategori berhasil diperbarui.' : 'Master Kategori (ID otomatis) berhasil ditambahkan.',
                  });
                }
              }}
            >
              <div className="rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs font-bold text-[#0B5E3B]">
                {editingId ? `Mengedit Kategori ID: ${editingId}` : 'ID Kategori dibuat otomatis oleh sistem.'}
              </div>
              <ClayInput
                label="Nama Kategori"
                placeholder="Mis: Peralatan Bengkel"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
              <div className="space-y-2 rounded-2xl border border-[#A7D7C5] bg-[#F5FBF8] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                    Tandai SKU Barang &amp; Atur Min/Max ({Object.keys(catSelectedSkus).length} dipilih)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const XLSX = await import('xlsx');
                          const ws = XLSX.utils.aoa_to_sheet([
                            ['code', 'min_stock', 'max_stock'],
                            ['SP-BRG-6205', 5, 50],
                            ['SP-VLV-4V210', 2, 20],
                          ]);
                          const wb = XLSX.utils.book_new();
                          XLSX.utils.book_append_sheet(wb, ws, 'Template_SKU');
                          XLSX.writeFile(wb, 'template-sku-kategori.xlsx');
                          setFeedback({ ok: true, msg: 'Template SKU (template-sku-kategori.xlsx) berhasil diunduh.' });
                        } catch {
                          const csv = 'code;min_stock;max_stock\nSP-BRG-6205;5;50\nSP-VLV-4V210;2;20\n';
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'template-sku-kategori.csv';
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                          setFeedback({ ok: true, msg: 'Template SKU (CSV) berhasil diunduh.' });
                        }
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0B5E3B] shadow-xs ring-1 ring-[#A7D7C5]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Template SKU
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0B5E3B] shadow-xs ring-1 ring-[#A7D7C5]">
                    <Upload className="h-3.5 w-3.5" />
                    Import SKU (Excel)
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const XLSX = await import('xlsx');
                          const buf = await file.arrayBuffer();
                          const wb = XLSX.read(buf);
                          const ws = wb.Sheets[wb.SheetNames[0]];
                          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
                          const nextSelected = { ...catSelectedSkus };
                          const missing: Array<{ code: string; min: string; max: string }> = [];
                          for (const r of rows) {
                            const rawCode = String(
                              r.code ?? r.kode ?? r.kode_barang ?? r.KodeBarang ?? r.sku ?? r.SKU ?? ''
                            ).trim();
                            if (!rawCode) continue;
                            const minVal = String(r.min_stock ?? r.stok_min ?? r.min ?? r.Min ?? '').trim();
                            const maxVal = String(r.max_stock ?? r.stok_max ?? r.max ?? r.Max ?? '').trim();
                            const mat = materials.find((m) => m.code.toLowerCase() === rawCode.toLowerCase());
                            if (mat) {
                              nextSelected[mat.id] = {
                                min: minVal || (mat.min_stock != null ? String(mat.min_stock) : ''),
                                max: maxVal || (mat.max_stock != null ? String(mat.max_stock) : ''),
                              };
                            } else {
                              missing.push({ code: rawCode, min: minVal, max: maxVal });
                            }
                          }
                          setCatSelectedSkus(nextSelected);
                          setCatMissingSkus(missing);
                        } catch {
                          setFeedback({ ok: false, msg: 'Gagal membaca file Excel SKU.' });
                        }
                      }}
                    />
                  </label>
                  </div>
                </div>
                <ClayInput
                  type="search"
                  placeholder="Cari SKU atau nama barang..."
                  value={catSkuQuery}
                  onChange={(e) => setCatSkuQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                />
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {materials
                    .filter((m) => {
                      const qLower = catSkuQuery.trim().toLowerCase();
                      if (!qLower) return true;
                      return m.code.toLowerCase().includes(qLower) || m.name.toLowerCase().includes(qLower);
                    })
                    .sort((a, b) => {
                      const aSel = catSelectedSkus[a.id] ? 1 : 0;
                      const bSel = catSelectedSkus[b.id] ? 1 : 0;
                      return bSel - aSel;
                    })
                    .slice(0, 60)
                    .map((m) => {
                      const checked = Boolean(catSelectedSkus[m.id]);
                      const limits = catSelectedSkus[m.id] ?? {
                        min: m.min_stock != null ? String(m.min_stock) : '',
                        max: m.max_stock != null ? String(m.max_stock) : '',
                      };
                      return (
                        <div key={m.id} className="rounded-xl bg-white p-2 text-xs ring-1 ring-[#D7EFE4]">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setCatSelectedSkus((prev) => {
                                  const next = { ...prev };
                                  if (e.target.checked) {
                                    next[m.id] = limits;
                                  } else {
                                    delete next[m.id];
                                  }
                                  return next;
                                });
                              }}
                              className="h-4 w-4 accent-[#0B5E3B]"
                            />
                            <span className="font-mono font-extrabold text-[#0B5E3B]">{m.code}</span>
                            <span className="truncate text-[#4C6B5D]">{m.name}</span>
                            {m.category_id && m.category_id !== editingId && (() => {
                              const otherCat = categories.find((c) => c.id === m.category_id);
                              return otherCat ? (
                                <span
                                  className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                                  style={{ backgroundColor: otherCat.color || '#64748B' }}
                                >
                                  {otherCat.name}
                                </span>
                              ) : null;
                            })()}
                          </label>
                          {checked && (
                            <div className="mt-1.5 grid grid-cols-2 gap-2 pl-6">
                              <input
                                type="number"
                                min={0}
                                placeholder="Min"
                                value={limits.min}
                                onChange={(e) =>
                                  setCatSelectedSkus((prev) => ({
                                    ...prev,
                                    [m.id]: { ...limits, min: e.target.value },
                                  }))
                                }
                                className="rounded-lg border border-[#A7D7C5] px-2 py-1 text-xs font-bold text-[#0B5E3B]"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Max"
                                value={limits.max}
                                onChange={(e) =>
                                  setCatSelectedSkus((prev) => ({
                                    ...prev,
                                    [m.id]: { ...limits, max: e.target.value },
                                  }))
                                }
                                className="rounded-lg border border-[#A7D7C5] px-2 py-1 text-xs font-bold text-[#0B5E3B]"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
                {catMissingSkus.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                    <p className="font-extrabold">
                      {catMissingSkus.length} SKU belum terdaftar di Master Barang:
                    </p>
                    <div className="max-h-28 space-y-1 overflow-y-auto">
                      {catMissingSkus.map((item) => (
                        <div key={item.code} className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold">{item.code}</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const targetCatId =
                                  editingId ?? categories[0]?.id ?? 'cat-1';
                                const addRes = await addMaterial({
                                  code: item.code,
                                  name: item.code,
                                  unit: 'PCS',
                                  category_id: targetCatId,
                                  min_stock: parseLimitInput(item.min) ?? 5,
                                  max_stock: parseLimitInput(item.max) ?? 50,
                                  barcode: item.code,
                                });
                                if (addRes.ok) {
                                  setCatMissingSkus((prev) => prev.filter((x) => x.code !== item.code));
                                  setFeedback({ ok: true, msg: `SKU ${item.code} ditambahkan ke Master Barang.` });
                                }
                              }}
                              className="rounded-lg bg-[#0B5E3B] px-2 py-1 text-[10px] font-bold text-white"
                            >
                              + Tambah Langsung
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTab('materials');
                                setMatCode(item.code);
                                setMatMin(item.min);
                                setMatMax(item.max);
                                setFormModalOpen(true);
                              }}
                              className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#0B5E3B] ring-1 ring-[#A7D7C5]"
                            >
                              Manual
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
                  Warna Kategori (Kode Hex atau Palet Warna)
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Pilih warna Kategori"
                    value={/^#[0-9a-fA-F]{6}$/.test(catColor) ? catColor : '#0B5E3B'}
                    onChange={(e) => setCatColor(e.target.value.toUpperCase())}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-2xl border border-[#A7D7C5] bg-white p-1"
                  />
                  <ClayInput
                    placeholder="#0B5E3B"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {STORLOC_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCatColor(hex)}
                      aria-label={`Pilih warna kategori ${hex}`}
                      className={`h-11 w-11 rounded-xl border-2 transition-transform active:scale-95 ${
                        catColor.toUpperCase() === hex ? 'scale-110 border-[#0B5E3B] ring-2 ring-[#A7D7C5]' : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan Kategori' : 'Simpan Kategori'}
              </ClayButton>
            </form>
          )}

          {tab === 'departments' && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update Departement' : 'Konfirmasi Tambah Departement',
                  message: editingId
                    ? `Simpan perubahan Departement "${deptName}"?`
                    : `Tambahkan Departement baru "${deptName}" ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const res = editingId ? await updateDepartment(editingId, deptName) : await addDepartment(deptName);
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan Departement.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({
                    ok: true,
                    msg: wasEdit
                      ? 'Master Departement berhasil diperbarui.'
                      : 'Master Departement (ID otomatis) berhasil ditambahkan.',
                  });
                }
              }}
            >
              <div className="rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs font-bold text-[#0B5E3B]">
                {editingId ? `Mengedit Departement ID: ${editingId}` : 'ID Departement dibuat otomatis oleh sistem.'}
              </div>
              <ClayInput
                label="Nama Departement"
                placeholder="Mis: Maintenance Utilitas"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
              />
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan Departement' : 'Simpan Departement'}
              </ClayButton>
            </form>
          )}

          {tab === 'users' && permissions.canAccessUserDatabase && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                const ok = await confirmAction({
                  title: editingId ? 'Konfirmasi Update User' : 'Konfirmasi Tambah User',
                  message: editingId
                    ? `Simpan perubahan akun User ${editingId} (${userName})?`
                    : `Tambahkan akun User baru ${userNik} (${userName}) ke database?`,
                  confirmLabel: 'Ya, Simpan',
                  danger: false,
                });
                if (!ok) return;
                const res = editingId
                  ? await updateUser(editingId, {
                      name: userName,
                      role: userRole,
                      email: userEmail.trim(),
                      password: userPassword || undefined,
                      page_permissions: userPages,
                    })
                  : await addUser({
                      nik: userNik,
                      name: userName,
                      role: userRole,
                      email: userEmail.trim(),
                      password: userPassword,
                      page_permissions: userPages,
                    });
                if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan User.' });
                else {
                  const wasEdit = Boolean(editingId);
                  resetForms();
                  setFeedback({
                    ok: true,
                    msg: wasEdit ? 'Data User berhasil diperbarui.' : 'User baru berhasil ditambahkan ke Database User.',
                  });
                }
              }}
            >
              <ClayInput
                label="NIK (ID Primary Key Unik)"
                placeholder="Mis: 300005"
                disabled={Boolean(editingId)}
                value={userNik}
                onChange={(e) => setUserNik(e.target.value)}
              />
              <ClayInput
                label="Nama Operator / User"
                placeholder="Mis: Agus Pratama"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
              />
              <ClayInput
                label="Email Pemulihan (Opsional, untuk Reset Password)"
                type="email"
                placeholder="Mis: agus@perusahaan.com"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
              />
              <ClaySelect label="Role Hak Akses" value={userRole} onChange={(e) => setUserRole(e.target.value as StaffRole)}>
                <option value="operator">Operator</option>
                <option value="pengawas">Pengawas</option>
                <option value="admin">Admin</option>
              </ClaySelect>
              <ClayPasswordInput
                label={editingId ? 'Password Baru (Kosongkan jika tetap)' : 'Password Akun (Min. 8 Karakter, Huruf + Angka)'}
                placeholder={editingId ? 'Kosongkan jika tidak diganti' : 'Contoh: Gudang2026'}
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
              />
              <div className="space-y-2 rounded-2xl border border-[#A7D7C5]/75 bg-[#F5FBF8] p-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                  Izin Akses Per Halaman (Tidak Diizinkan / Read Only / Full Akses)
                </p>
                <div className="space-y-2">
                  {PAGE_PERMISSION_LABELS.map(({ key, label }) => {
                    const level: PageAccessLevel = userPages[key] ?? 'full';
                    const lockedSelfDb = editingId === currentUser?.nik && key === 'database';
                    return (
                      <div
                        key={key}
                        className="flex flex-col gap-1.5 rounded-xl bg-white p-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="text-xs font-extrabold text-[#0B5E3B]">{label}</span>
                        <div className="grid grid-cols-3 gap-1" role="group" aria-label={`Izin halaman ${label}`}>
                          {(['none', 'read', 'full'] as const).map((opt) => {
                            const active = level === opt;
                            const disabled = lockedSelfDb && opt !== 'full';
                            const activeCls =
                              opt === 'none'
                                ? 'bg-[#C62828] text-white'
                                : opt === 'read'
                                  ? 'bg-[#B45309] text-white'
                                  : 'bg-[#2E7D32] text-white';
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={disabled}
                                aria-pressed={active}
                                onClick={() =>
                                  setUserPages((prev) => ({
                                    ...prev,
                                    [key as PageKey]: opt,
                                  }))
                                }
                                className={`min-h-[44px] rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                                  active
                                    ? `${activeCls} shadow-2xs`
                                    : 'bg-[#F5FBF8] text-[#4C6B5D] hover:bg-[#E8F6F0]'
                                } ${disabled ? 'cursor-not-allowed opacity-45' : ''}`}
                              >
                                {PAGE_ACCESS_LABELS[opt]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <ClayButton type="submit" variant={editingId ? 'dark' : 'primary'} fullWidth>
                {editingId ? 'Simpan Perubahan User' : 'Simpan User'}
              </ClayButton>
            </form>
          )}
          </ClayCard>
        </div>
      )}

      {/* Daftar Data Master Full Width */}
      <ClayCard className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
              Daftar Data {tabs.find((t) => t.id === tab)?.label}
            </h2>
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              {tab === 'materials' && (
                <ClayButton
                  variant={filterOpen || activeDbFilterCount > 0 ? 'primary' : 'white'}
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-expanded={filterOpen}
                  className="shrink-0 px-3 text-xs"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filter
                  {activeDbFilterCount > 0 && (
                    <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
                      {activeDbFilterCount}
                    </span>
                  )}
                </ClayButton>
              )}
              <select
                aria-label="Urutkan data master"
                value={dbSort}
                onChange={(e) => setDbSort(e.target.value as typeof dbSort)}
                className="clay-input min-h-[44px] w-full sm:w-48 px-3 py-2 text-xs font-bold"
              >
                <option value="primary-asc">{dbSortLabels.pAsc}</option>
                <option value="primary-desc">{dbSortLabels.pDesc}</option>
                <option value="secondary-asc">{dbSortLabels.sAsc}</option>
                <option value="secondary-desc">{dbSortLabels.sDesc}</option>
              </select>
              <div className="relative w-full min-w-[200px] sm:w-56 sm:flex-none">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B5E3B]" />
                <input
                  type="search"
                  aria-label="Cari di tabel database"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari di tabel..."
                  style={{ paddingLeft: '2.3rem' }}
                  className="clay-input min-h-[44px] w-full py-2 pr-3 text-xs"
                />
              </div>
            </div>
          </div>

          {filterOpen && tab === 'materials' && (
            <div className="space-y-2 rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8] p-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {tab === 'materials' && (
                  <ClaySelect
                    label="Kategori"
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                  >
                    <option value="all">Semua Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </ClaySelect>
                )}
              </div>
              {activeDbFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCategory('all');
                    setFilterStorloc('all');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#FDECEC] px-2.5 py-1 text-[11px] font-bold text-[#8B1A1A]"
                >
                  <X className="h-3 w-3" />
                  Reset Filter
                </button>
              )}
            </div>
          )}

          {/* Toolbar Fitur Tandai (Admin & Pengawas) */}
          {permissions.canDelete && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E8F6F0] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  disabled={visibleDeletableIds.length === 0}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-extrabold text-[#0B5E3B] shadow-2xs disabled:opacity-50"
                >
                  {allVisibleSelected ? <CheckSquare aria-hidden="true" className="h-4 w-4 text-[#2E7D32]" /> : <Square aria-hidden="true" className="h-4 w-4" />}
                  {allVisibleSelected ? 'Batal Tandai' : 'Tandai Semua'}
                </button>
                {selectedIds.length > 0 && (
                  <>
                    <span className="rounded-full bg-[#0B5E3B] px-2.5 py-1 text-[11px] font-extrabold text-white">
                      {selectedIds.length} ditandai
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="min-h-[44px] rounded-xl bg-white/80 px-3 py-1.5 text-[11px] font-bold text-[#4C6B5D]"
                    >
                      Reset
                    </button>
                  </>
                )}
              </div>

              {selectedIds.length > 0 && (
                <ClayButton
                  variant="danger"
                  onClick={() =>
                    setConfirmDelete({
                      label: `${selectedIds.length} data ${tabs.find((t) => t.id === tab)?.label} terpilih`,
                      run: async () => {
                        const res = await bulkDeleteDatabase(tab, selectedIds);
                        if (res.ok) setSelectedIds([]);
                        return res;
                      },
                    })
                  }
                  className="min-h-[40px] px-3 text-xs"
                >
                  <Trash2 className="h-4 w-4" />
                  Hapus Terpilih ({selectedIds.length})
                </ClayButton>
              )}
            </div>
          )}

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {tab === 'materials' &&
              sortDbItems(
                materials.filter((m) => {
                  if (filterCategory !== 'all' && m.category_id !== filterCategory) return false;
                  return !q || m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
                }),
                (m) => m.code,
                (m) => m.name
              ).map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === m.id || selectedIds.includes(m.id) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(m.id, m.code)}
                      <div className="min-w-0">
                        <p className="font-mono font-extrabold text-[#2E7D32]">{m.code}</p>
                        <p className="truncate font-extrabold text-[#0B5E3B]">{m.name}</p>
                        <p className="text-[#4C6B5D]">
                          Satuan: <strong>{m.unit}</strong> • {categoriesById.get(m.category_id)?.name ?? '-'}
                          {m.min_stock !== null && m.min_stock !== undefined ? ` • Min: ${m.min_stock}` : ''}
                          {m.max_stock !== null && m.max_stock !== undefined ? ` • Max: ${m.max_stock}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setMatCode(m.code);
                          setMatName(m.name);
                          setMatUnit(m.unit);
                          setMatAliases(m.aliases.join(', '));
                          setMatCatId(m.category_id ?? '');
                          setMatMin(m.min_stock !== null && m.min_stock !== undefined ? String(m.min_stock) : '');
                          setMatMax(m.max_stock !== null && m.max_stock !== undefined ? String(m.max_stock) : '');
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${m.code}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `Barang ${m.code} (${m.name})`,
                              run: () => deleteMaterial(m.id),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${m.code}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'racks' &&
              sortDbItems(
                racks.filter((r) => !q || r.code.toLowerCase().includes(q) || r.rack_name.toLowerCase().includes(q)),
                (r) => r.code,
                (r) => r.level
              ).map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === r.id || selectedIds.includes(r.id) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(r.id, r.code)}
                      <div>
                        <span className="rounded-lg bg-[#0B5E3B] px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                          {r.code}
                        </span>
                        <p className="mt-1 font-bold text-[#0B5E3B]">
                          Nama: {r.rack_name} • {r.level}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(r.id);
                          setRackName(r.rack_name);
                          setRackLevel(r.level);
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${r.code}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `Rak ${r.code}`,
                              run: () => deleteRack(r.id),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${r.code}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'plants' &&
              sortDbItems(
                plants.filter((p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)),
                (p) => p.code,
                (p) => p.name
              ).map((p) => (
                  <div
                    key={p.code}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === p.code || selectedIds.includes(p.code) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(p.code, p.code)}
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-6 w-6 shrink-0 rounded-full border border-black/15 shadow-2xs"
                          style={{ backgroundColor: p.color || '#0B5E3B' }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-mono text-sm font-extrabold text-[#0B5E3B]">{p.code}</p>
                          <p className="font-bold text-[#4C6B5D]">{p.name}</p>
                          <p className="font-mono text-[11px] text-[#4C6B5D]">Warna: {p.color || '#0B5E3B'}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(p.code);
                          setPlantCode(p.code);
                          setPlantName(p.name);
                          setPlantColor(p.color || '#0B5E3B');
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${p.code}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `Plant ${p.code} (${p.name})`,
                              run: () => deletePlant(p.code),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${p.code}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'storlocs' &&
              sortDbItems(
                storlocs.filter((s) => !q || s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)),
                (s) => s.code,
                (s) => s.name
              ).map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === s.id || selectedIds.includes(s.id) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(s.id, s.code)}
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-6 w-6 shrink-0 rounded-lg border border-black/15 shadow-2xs"
                          style={{ backgroundColor: s.color || '#2E7D32' }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-mono text-sm font-extrabold text-[#0B5E3B]">{s.code}</p>
                          <p className="font-bold text-[#4C6B5D]">{s.name}</p>
                          <p className="text-[11px] font-mono text-[#4C6B5D]">
                            ID: {s.id} • Warna: {s.color || '#2E7D32'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(s.id);
                          setSlCode(s.code);
                          setSlName(s.name);
                          setSlColor(s.color || '#2E7D32');
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${s.code}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `StorLoc ${s.code} (${s.name})`,
                              run: () => deleteStorloc(s.id),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${s.code}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'categories' &&
              sortDbItems(
                categories.filter((c) => !q || c.name.toLowerCase().includes(q)),
                (c) => c.name,
                (c) => c.id
              ).map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === c.id || selectedIds.includes(c.id) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(c.id, c.name)}
                      <span
                        className="h-6 w-6 shrink-0 rounded-xl border border-white shadow-2xs"
                        style={{ backgroundColor: c.color || '#0B5E3B' }}
                        title={`Warna ${c.color || '#0B5E3B'}`}
                      />
                      <div>
                        <p className="text-sm font-extrabold text-[#0B5E3B]">{c.name}</p>
                        <p className="font-mono text-[11px] text-[#4C6B5D]">
                          ID: {c.id} • Warna: {c.color || '#0B5E3B'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id);
                          setCatName(c.name);
                          setCatColor(c.color || '#0B5E3B');
                          const initialSelected: Record<string, { min: string; max: string }> = {};
                          for (const m of materials) {
                            if (m.category_id === c.id) {
                              initialSelected[m.id] = {
                                min: m.min_stock != null ? String(m.min_stock) : '',
                                max: m.max_stock != null ? String(m.max_stock) : '',
                              };
                            }
                          }
                          setCatSelectedSkus(initialSelected);
                          setCatMissingSkus([]);
                          setCatSkuQuery('');
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `Kategori ${c.name}`,
                              run: () => deleteCategory(c.id),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${c.name}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'departments' &&
              sortDbItems(
                departments.filter((d) => !q || d.name.toLowerCase().includes(q)),
                (d) => d.name,
                (d) => d.id
              ).map((d) => (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                      editingId === d.id || selectedIds.includes(d.id) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderSelectBox(d.id, d.name)}
                      <div>
                        <p className="text-sm font-extrabold text-[#0B5E3B]">{d.name}</p>
                        <p className="text-[11px] text-[#4C6B5D]">ID Otomatis: {d.id}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(d.id);
                          setDeptName(d.name);
                          setFeedback(null);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                        aria-label={`Edit ${d.name}`}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      {permissions.canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `Departement ${d.name}`,
                              run: () => deleteDepartment(d.id),
                            })
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                          aria-label={`Hapus ${d.name}`}
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

            {tab === 'users' &&
              permissions.canAccessUserDatabase &&
              sortDbItems(
                users.filter((u) => !q || u.nik.toLowerCase().includes(q) || u.name.toLowerCase().includes(q)),
                (u) => u.nik,
                (u) => u.name
              ).map((u) => {
                  const isSelf = currentUser?.nik === u.nik;
                  return (
                    <div
                      key={u.nik}
                      className={`flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                        editingId === u.nik || selectedIds.includes(u.nik) ? 'border-2 border-[#2E7D32] bg-[#E8F6F0]' : 'bg-[#F5FBF8]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {renderSelectBox(u.nik, u.name, isSelf)}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-[#0B5E3B] px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                              NIK: {u.nik}
                            </span>
                            <span className="rounded-full bg-[#E8F6F0] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#0B5E3B]">
                              {u.role}
                            </span>
                            {isSelf && (
                              <span className="rounded-full bg-[#FFF5D9] px-2 py-0.5 text-[10px] font-bold text-[#7A4B00]">
                                Anda
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-extrabold text-[#0B5E3B]">{u.name}</p>
                          {u.email && <p className="text-[11px] font-semibold text-[#4C6B5D]">{u.email}</p>}
                          <p className="mt-1 text-[11px] font-medium text-[#4C6B5D]">
                            Akses:{' '}
                            {PAGE_PERMISSION_LABELS.map(({ key, label }) => {
                              const perms = normalizePagePermissions(u.page_permissions, DEFAULT_STAFF_PAGES);
                              const lv = perms[key];
                              if (lv === 'none') return null;
                              return `${label}${lv === 'read' ? ' (RO)' : ''}`;
                            })
                              .filter(Boolean)
                              .join(', ') || 'Tidak ada akses'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(u.nik);
                            setUserNik(u.nik);
                            setUserName(u.name);
                            setUserRole(u.role);
                            setUserEmail(u.email ?? '');
                            setUserPassword('');
                            setUserPages(normalizePagePermissions(u.page_permissions, DEFAULT_STAFF_PAGES));
                            setFeedback(null);
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F6F0] text-[#0B5E3B]"
                          aria-label={`Edit user ${u.nik}`}
                        >
                          <Pencil aria-hidden="true" className="h-4 w-4" />
                        </button>
                        {permissions.canDelete && !isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                label: `User NIK ${u.nik} (${u.name})`,
                                run: () => deleteUser(u.nik),
                              })
                            }
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEC] text-[#C62828]"
                            aria-label={`Hapus user ${u.nik}`}
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
          </div>
        </ClayCard>

      {/* Tombol Floating Tambah Data Baru */}
      {permissions.canEditDatabase && (
        <button
          type="button"
          onClick={() => {
            resetForms();
            setFormModalOpen(true);
          }}
          aria-label={`Tambah Data ${tabs.find((t) => t.id === tab)?.label ?? ''}`}
          className="clay-btn clay-btn-primary fixed bottom-24 right-4 z-30 flex items-center gap-2 rounded-full px-5 py-3.5 text-sm font-extrabold shadow-xl lg:bottom-8 lg:right-8"
        >
          <Plus className="h-5 w-5" strokeWidth={2.8} />
          Tambah {tabs.find((t) => t.id === tab)?.label}
        </button>
      )}

      {/* Modal Konfirmasi Hapus */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#072E1E]/45 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="db-confirm-delete-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setConfirmDelete(null);
          }}
        >
          <div className="clay-card w-full max-w-sm space-y-4 p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FDECEC] text-[#C62828]">
                <AlertTriangle aria-hidden="true" className="h-6 w-6" />
              </div>
              <div>
                <h3 id="db-confirm-delete-title" className="text-base font-extrabold text-[#0B5E3B]">Konfirmasi Hapus Data</h3>
                <p className="mt-1 text-xs text-[#4C6B5D]">
                  Apakah Anda yakin ingin menghapus <strong className="text-[#0B5E3B]">{confirmDelete.label}</strong>?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <ClayButton variant="white" disabled={deleting} onClick={() => setConfirmDelete(null)}>
                Batal
              </ClayButton>
              <ClayButton variant="danger" disabled={deleting} onClick={() => void executeConfirmedDelete()}>
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </ClayButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
