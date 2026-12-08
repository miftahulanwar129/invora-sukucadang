import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Heart, Layers, QrCode, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayChip, StatusBadge } from '../components/clay/ClayChip';
import { ClaySelect } from '../components/clay/ClayInput';
import { searchMaterialsFuzzy } from '../lib/fuzzySearch';
import { useInvora } from '../lib/store';
import type { Rack } from '../types/invora';

interface BinLocPageProps {
  onOpenMaterial: (materialId: string) => void;
  onOpenRack: (rackId: string) => void;
  onOpenScanner: () => void;
}

export const BinLocPage: React.FC<BinLocPageProps> = ({ onOpenMaterial, onOpenRack, onOpenScanner }) => {
  const {
    materials,
    racks,
    storlocs,
    categories,
    stocks,
    favoriteIds,
    recentSearches,
    getMaterialTotalStock,
    getMaterialStockHealth,
    getMaterialStockRows,
    getMaterialJalurStocks,
    getRackContents,
    recordRecentSearch,
  } = useInvora();

  const [tab, setTab] = useState<'materials' | 'racks'>('materials');
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedStorloc, setSelectedStorloc] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyFavorite, setOnlyFavorite] = useState(false);
  const [materialSort, setMaterialSort] = useState<
    'relevance' | 'code-asc' | 'code-desc' | 'name-asc' | 'name-desc' | 'stock-desc' | 'stock-asc'
  >('relevance');
  const [rackSort, setRackSort] = useState<'code-asc' | 'code-desc' | 'items-desc' | 'items-asc'>('code-asc');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (filterOpen) setFilterOpen(false);
        else if (query) setQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filterOpen, query]);
  const activeFilterCount = (selectedStorloc !== 'all' ? 1 : 0) + (tab === 'materials' && selectedCategory !== 'all' ? 1 : 0);

  const storlocsById = useMemo(() => new Map(storlocs.map((s) => [s.id, s])), [storlocs]);
  const racksById = useMemo(() => new Map(racks.map((r) => [r.id, r])), [racks]);

  const racksByMaterial = useMemo(() => {
    const map = new Map<string, Rack[]>();
    for (const st of stocks) {
      const r = racksById.get(st.rack_id);
      if (!r) continue;
      const list = map.get(st.material_id) ?? [];
      list.push(r);
      map.set(st.material_id, list);
    }
    return map;
  }, [racksById, stocks]);

  const filteredMaterials = useMemo(() => {
    const fuzzy = searchMaterialsFuzzy(query, materials, racksByMaterial, storlocsById);
    const list = fuzzy.filter((m) => {
      if (onlyFavorite && !favoriteIds.includes(m.id)) return false;
      if (selectedCategory !== 'all' && m.category_id !== selectedCategory) return false;
      if (selectedStorloc !== 'all') {
        const rows = getMaterialStockRows(m.id);
        const matchStock = rows.some((r) => r.storloc?.id === selectedStorloc);
        if (!matchStock) return false;
      }
      return true;
    });
    if (materialSort === 'relevance') return list;
    const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    return [...list].sort((a, b) => {
      if (materialSort === 'code-asc') return collator.compare(a.code, b.code);
      if (materialSort === 'code-desc') return collator.compare(b.code, a.code);
      if (materialSort === 'name-asc') return collator.compare(a.name, b.name);
      if (materialSort === 'name-desc') return collator.compare(b.name, a.name);
      const qtyA = getMaterialTotalStock(a.id);
      const qtyB = getMaterialTotalStock(b.id);
      return materialSort === 'stock-desc' ? qtyB - qtyA : qtyA - qtyB;
    });
  }, [
    favoriteIds,
    getMaterialStockRows,
    getMaterialTotalStock,
    materialSort,
    materials,
    onlyFavorite,
    query,
    racksByMaterial,
    selectedCategory,
    selectedStorloc,
    storlocsById,
  ]);

  const filteredRacks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = racks.filter((r) => {
      if (selectedStorloc !== 'all' && r.storloc_id !== selectedStorloc) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.rack_name.toLowerCase().includes(q) ||
        r.level.toLowerCase().includes(q)
      );
    });
    const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    return [...list].sort((a, b) => {
      if (rackSort === 'code-asc') return collator.compare(a.code, b.code);
      if (rackSort === 'code-desc') return collator.compare(b.code, a.code);
      const cntA = getRackContents(a.id).length;
      const cntB = getRackContents(b.id).length;
      return rackSort === 'items-desc' ? cntB - cntA : cntA - cntB;
    });
  }, [getRackContents, query, rackSort, racks, selectedStorloc]);

  const handleOpenMaterial = (materialId: string) => {
    if (query.trim()) {
      void recordRecentSearch(query.trim(), materialId);
    }
    onOpenMaterial(materialId);
  };

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-white">BIN Loc & Pencarian</h1>
            <p className="text-xs text-[#D4EFE4]">Cari kode, nama, alias, atau lokasi rak (toleran typo)</p>
          </div>
          <ClayButton variant="mint" onClick={onOpenScanner} className="px-3">
            <QrCode className="h-5 w-5" />
            Scan
          </ClayButton>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#0B5E3B]" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tekan / untuk cari: laher, bering 6205, A1..."
            style={{ paddingLeft: '2.9rem' }}
            className="clay-input pr-4"
          />
        </div>
      </ClayCard>

      {/* Switch Barang vs Rak */}
      <div className="grid grid-cols-2 gap-2.5">
        <ClayButton variant={tab === 'materials' ? 'primary' : 'white'} onClick={() => setTab('materials')}>
          <Sparkles className="h-4 w-4" />
          Barang ({filteredMaterials.length})
        </ClayButton>
        <ClayButton variant={tab === 'racks' ? 'primary' : 'white'} onClick={() => setTab('racks')}>
          <Layers className="h-4 w-4" />
          Rak / BIN ({filteredRacks.length})
        </ClayButton>
      </div>

      {/* Toolbar Tombol Filter, Favorit & Urutkan */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ClayButton
            variant={filterOpen || activeFilterCount > 0 ? 'primary' : 'white'}
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            className="px-3.5 text-xs"
          >
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
            Filter
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B5E3B]">
                {activeFilterCount}
              </span>
            )}
          </ClayButton>

          <ClayChip active={onlyFavorite} onClick={() => setOnlyFavorite((v) => !v)}>
            <Heart aria-hidden="true" className="h-3.5 w-3.5" fill={onlyFavorite ? 'currentColor' : 'none'} />
            Favorit ({favoriteIds.length})
          </ClayChip>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedStorloc('all');
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#FDECEC] px-3.5 py-1 text-xs font-bold text-[#8B1A1A]"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>

        {tab === 'materials' ? (
          <select
            aria-label="Urutkan daftar barang"
            value={materialSort}
            onChange={(e) => setMaterialSort(e.target.value as typeof materialSort)}
            className="clay-input min-h-[44px] w-full sm:w-52 px-3 py-1.5 text-xs font-bold"
          >
            <option value="relevance">Urut: Paling Relevan</option>
            <option value="code-asc">Urut: Kode Barang (A-Z)</option>
            <option value="code-desc">Urut: Kode Barang (Z-A)</option>
            <option value="name-asc">Urut: Nama Barang (A-Z)</option>
            <option value="name-desc">Urut: Nama Barang (Z-A)</option>
            <option value="stock-desc">Urut: Stok Terbanyak</option>
            <option value="stock-asc">Urut: Stok Paling Sedikit</option>
          </select>
        ) : (
          <select
            aria-label="Urutkan daftar rak"
            value={rackSort}
            onChange={(e) => setRackSort(e.target.value as typeof rackSort)}
            className="clay-input min-h-[44px] w-full sm:w-52 px-3 py-1.5 text-xs font-bold"
          >
            <option value="code-asc">Urut: Kode Rak (A-Z)</option>
            <option value="code-desc">Urut: Kode Rak (Z-A)</option>
            <option value="items-desc">Urut: Isi Rak Terbanyak</option>
            <option value="items-asc">Urut: Isi Rak Paling Sedikit</option>
          </select>
        )}
      </div>

      {/* Panel Dropdown Filter (Kategori & StorLoc) */}
      {filterOpen && (
        <ClayCard padding="sm" className="grid gap-3 sm:grid-cols-2">
          {tab === 'materials' && (
            <ClaySelect
              label="Kategori"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="all">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </ClaySelect>
          )}
          <ClaySelect
            label="StorLoc"
            value={selectedStorloc}
            onChange={(e) => setSelectedStorloc(e.target.value)}
          >
            <option value="all">Semua StorLoc</option>
            {storlocs.map((sl) => (
              <option key={sl.id} value={sl.id}>
                {sl.code} - {sl.name}
              </option>
            ))}
          </ClaySelect>
        </ClayCard>
      )}

      {/* Terakhir Dicari */}
      {recentSearches.length > 0 && !query && tab === 'materials' && (
        <ClayCard padding="sm" className="space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#0B5E3B]">
            <Clock className="h-3.5 w-3.5" />
            Terakhir Dicari
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recentSearches.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => (r.materialId ? onOpenMaterial(r.materialId) : setQuery(r.query))}
                className="min-h-[44px] rounded-full bg-[#E8F6F0] px-3.5 py-2 text-xs font-bold text-[#0B5E3B] active:scale-95"
              >
                {r.query}
              </button>
            ))}
          </div>
        </ClayCard>
      )}

      {/* Daftar Barang atau Daftar Rak */}
      {tab === 'materials' ? (
        <div className="space-y-2.5">
          {filteredMaterials.length === 0 ? (
            <ClayCard padding="md" className="text-center">
              <p className="text-sm font-extrabold text-[#0B5E3B]">Barang tidak ditemukan</p>
              <p className="mt-1 text-xs text-[#4C6B5D]">Coba kata kunci alias lain atau reset filter jalur/favorit.</p>
            </ClayCard>
          ) : (
            filteredMaterials.map((mat) => {
              const total = getMaterialTotalStock(mat.id);
              const health = getMaterialStockHealth(mat.id);
              const jalurs = getMaterialJalurStocks(mat.id);
              const isFav = favoriteIds.includes(mat.id);

              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => handleOpenMaterial(mat.id)}
                  className="clay-card block w-full p-4 text-left transition-transform active:scale-99"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#E8F6F0] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#0B5E3B]">
                          {mat.code}
                        </span>
                        {isFav && <Heart className="h-3.5 w-3.5 text-[#C62828]" fill="currentColor" />}
                      </div>
                      <h3 className="mt-1 text-sm font-extrabold text-[#0B5E3B]">{mat.name}</h3>
                    </div>
                    <StatusBadge status={health} qty={total} unit={mat.unit} />
                  </div>

                  {/* Stok Jalur per (Kode Barang, StorLoc, Plant): warna badge diperjelas */}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {jalurs.length === 0 ? (
                      <span className="rounded-xl border border-[#F7B7B7] bg-[#FDECEC] px-2.5 py-1 text-[11px] font-bold text-[#8B1A1A]">
                        Belum ada stok di jalur
                      </span>
                    ) : (
                      jalurs.map((jl) => {
                        const plColor = jl.plant?.color || '#0B5E3B';
                        const slColor = jl.storloc?.color || '#2E7D32';
                        return (
                          <span
                            key={jl.key}
                            className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border-2 bg-[#F5FBF8] px-2 py-1 text-[11px] font-bold text-[#0B5E3B] shadow-2xs"
                            style={{ borderColor: slColor }}
                          >
                            <span
                              className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wide text-white shadow-2xs"
                              style={{ backgroundColor: plColor }}
                            >
                              {jl.plantCode}
                            </span>
                            <span
                              className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wide text-white shadow-2xs"
                              style={{ backgroundColor: slColor }}
                            >
                              {jl.storloc?.code ?? '-'}
                            </span>
                            <strong className="text-xs font-extrabold text-[#0B5E3B]">
                              {jl.totalQty} {mat.unit}
                            </strong>
                            <span className="rounded-md bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4C6B5D]">
                              {jl.racks.map((r) => `${r.rack?.code ?? '-'}:${r.qty}`).join(', ')}
                            </span>
                          </span>
                        );
                      })
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredRacks.map((rack) => {
            const contents = getRackContents(rack.id);
            return (
              <button
                key={rack.id}
                type="button"
                onClick={() => onOpenRack(rack.id)}
                className="clay-card flex flex-col justify-between p-4 text-left transition-transform active:scale-99"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-xl bg-[#0B5E3B] px-3 py-1 font-mono text-xs font-extrabold text-white">
                      {rack.code}
                    </span>
                    <h3 className="mt-2 text-base font-extrabold text-[#0B5E3B]">{rack.rack_name}</h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#4C6B5D]">
                      <span>{rack.level}</span>
                    </div>
                  </div>
                  <span className="rounded-2xl bg-[#E8F6F0] px-3 py-1.5 text-xs font-extrabold text-[#0B5E3B]">
                    {contents.length} item
                  </span>
                </div>
                <p className="mt-3 text-[11px] font-bold text-[#2E7D32]">Ketuk untuk lihat isi & QR Rak →</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
