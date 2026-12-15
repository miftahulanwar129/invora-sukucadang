import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  Copy,
  History,
  Lock,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ScannerModal } from '../components/ScannerModal';
import { OfflineQueuePanel } from '../components/OfflineQueuePanel';
import { ClayButton } from '../components/clay/ClayButton';
import { ClayCard } from '../components/clay/ClayCard';
import { ClayInput, ClayTextarea } from '../components/clay/ClayInput';
import { ClaySearchSelect, type SearchSelectOption } from '../components/clay/ClaySearchSelect';
import { useInvora, type ScanResult } from '../lib/store';
import type { TxType } from '../types/invora';

interface TransactionsPageProps {
  initialType?: Exclude<TxType, 'UNDO'> | 'OPNAME';
  initialMaterialId?: string;
}

interface LineDraft {
  id: string;
  materialId: string;
  rackId: string;
  storlocId: string;
  plantCode: string;
  qty: string;
  bonanItemId?: string;
  qtyReturned?: number;
}

interface ArchivedBonanDraft {
  id: string;
  savedAt: string;
  bonanNo: string;
  editingBonanNo: string | null;
  noMesin: string;
  noSpk: string;
  deptId: string;
  receiver: string;
  pic: string;
  reason: string;
  lines: LineDraft[];
}

const hasBonanContent = (d: {
  noMesin: string;
  noSpk: string;
  deptId: string;
  receiver: string;
  pic: string;
  reason: string;
  lines: LineDraft[];
}): boolean =>
  Boolean(
    d.noMesin.trim() ||
      d.noSpk.trim() ||
      d.deptId.trim() ||
      d.receiver.trim() ||
      d.pic.trim() ||
      d.reason.trim() ||
      d.lines.some((l) => l.materialId || l.rackId || l.storlocId)
  );

const makeEmptyLine = (defaultPlant = ''): LineDraft => ({
  id: crypto.randomUUID(),
  materialId: '',
  rackId: '',
  storlocId: '',
  plantCode: defaultPlant,
  qty: '1',
});

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  initialType = 'IN',
  initialMaterialId = '',
}) => {
  const {
    currentUser,
    permissions,
    pageAccess,
    materials,
    racks,
    storlocs,
    plants,
    departments,
    stocks,
    bonans,
    transactions,
    getNextBonanNumber,
    submitBatchIn,
    submitBonan,
    updateBonan,
    submitMutation,
    submitReturn,
    submitBatchAdjust,
    undoTransaction,
    logoutToAuthScreen,
    notify,
    confirmAction,
  } = useInvora();

  const [tab, setTab] = useState<Exclude<TxType, 'UNDO'> | 'OPNAME' | 'HISTORY'>(initialType);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [historySort, setHistorySort] = useState<'newest' | 'oldest' | 'qty-desc' | 'qty-asc' | 'code-asc'>('newest');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('ALL');
  const [historyMaterialFilter, setHistoryMaterialFilter] = useState<string>('');
  const [historyStorlocFilter, setHistoryStorlocFilter] = useState<string>('ALL');
  const [historySearch, setHistorySearch] = useState<string>('');

  // State Stock Opname / Cycle Count (Admin & Pengawas)
  const [opnameRackId, setOpnameRackId] = useState('');
  const [opnameCounts, setOpnameCounts] = useState<Record<string, string>>({});
  const [opnameNotes, setOpnameNotes] = useState('');

  useEffect(() => {
    if (feedback) {
      notify({
        type: feedback.ok ? 'success' : 'error',
        title: feedback.ok ? 'Transaksi' : 'Transaksi Gagal',
        message: feedback.msg,
        prominent: true,
      });
    }
  }, [feedback, notify]);

  // State Multi-Item untuk Goods Receipt, Bonan (OUT), Return, dan Adjust
  const [inLines, setInLines] = useState<LineDraft[]>([makeEmptyLine()]);

  const [bonanNo, setBonanNo] = useState('');
  const [bonanNoMesin, setBonanNoMesin] = useState('');
  const [bonanSpk, setBonanSpk] = useState('');
  const [bonanDeptId, setBonanDeptId] = useState('');
  const [bonanReceiver, setBonanReceiver] = useState('');
  const [bonanPic, setBonanPic] = useState('');
  const [bonanReason, setBonanReason] = useState('');
  const [bonanLines, setBonanLines] = useState<LineDraft[]>([makeEmptyLine()]);
  const [editingBonanNo, setEditingBonanNo] = useState<string | null>(null);
  const [archivedBonans, setArchivedBonans] = useState<ArchivedBonanDraft[]>([]);
  const [bonanDraftRestored, setBonanDraftRestored] = useState(false);
  const [archiveListOpen, setArchiveListOpen] = useState(false);
  const [activeArchiveId, setActiveArchiveId] = useState<string | null>(null);
  const bonanStorageUserKey = currentUser?.nik || 'guest';
  const bonanDraftStorageKey = `invora_bonan_draft_${bonanStorageUserKey}`;
  const bonanArchiveStorageKey = `invora_bonan_archives_${bonanStorageUserKey}`;
  const latestBonanDraftRef = React.useRef<ArchivedBonanDraft | null>(null);
  const activeArchiveIdRef = React.useRef<string | null>(null);
  const justSubmittedBonanRef = React.useRef(false);
  const draftHydratedRef = React.useRef(false);

  // State Mutasi
  const [mutMatId, setMutMatId] = useState('');
  const [mutStorlocId, setMutStorlocId] = useState('');
  const [mutPlantCode, setMutPlantCode] = useState('');
  const [mutFromRackId, setMutFromRackId] = useState('');
  const [mutToRackId, setMutToRackId] = useState('');
  const [mutQty, setMutQty] = useState('1');
  const [mutReason, setMutReason] = useState('');

  // State Return (dari No Bonan)
  const [retNoBonan, setRetNoBonan] = useState('');
  const [retLines, setRetLines] = useState<LineDraft[]>([makeEmptyLine()]);
  const [retReason, setRetReason] = useState('');

  // State Adjust (Admin / Pengawas)
  const [adjLines, setAdjLines] = useState<LineDraft[]>([makeEmptyLine()]);
  const [adjNotes, setAdjNotes] = useState('');

  // Scanner Picker context
  const [scanTarget, setScanTarget] = useState<
    | { mode: 'in' | 'bonan' | 'return' | 'adjust'; lineId: string }
    | { mode: 'mut_label' }
    | { mode: 'mut_to_rack' }
    | null
  >(null);

  const isReadOnlyTx = pageAccess.transactions === 'read';

  useEffect(() => {
    if (isReadOnlyTx) {
      setTab('HISTORY');
    } else if (initialType === 'ADJUST' && !permissions.canAdjust) {
      setTab('IN');
    } else {
      setTab(initialType);
    }
  }, [initialType, isReadOnlyTx, permissions.canAdjust]);

  useEffect(() => {
    if (initialMaterialId) {
      const m = materials.find((x) => x.id === initialMaterialId);
      if (m) {
        setInLines((prev) => [{ ...prev[0], materialId: m.id, storlocId: '', plantCode: '' }]);
        setMutMatId(m.id);
        setMutStorlocId(m.default_storloc_id);
        setMutPlantCode(m.plant_code);
      }
    }
  }, [initialMaterialId, materials]);

  useEffect(() => {
    try {
      const rawArchives = localStorage.getItem(bonanArchiveStorageKey);
      if (rawArchives) {
        const parsed = JSON.parse(rawArchives) as ArchivedBonanDraft[];
        if (Array.isArray(parsed)) setArchivedBonans(parsed);
      }
      const rawDraft = localStorage.getItem(bonanDraftStorageKey);
      if (rawDraft) {
        const saved = JSON.parse(rawDraft) as ArchivedBonanDraft;
        if (saved && hasBonanContent(saved)) {
          setEditingBonanNo(saved.editingBonanNo ?? null);
          if (saved.editingBonanNo || saved.bonanNo) setBonanNo(saved.bonanNo);
          setBonanNoMesin(saved.noMesin || '');
          setBonanSpk(saved.noSpk || '');
          setBonanDeptId(saved.deptId || '');
          setBonanReceiver(saved.receiver || '');
          setBonanPic(saved.pic || '');
          setBonanReason(saved.reason || '');
          setBonanLines(saved.lines?.length ? saved.lines : [makeEmptyLine()]);
          setActiveArchiveId(saved.id || null);
          activeArchiveIdRef.current = saved.id || null;
          setBonanDraftRestored(true);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      draftHydratedRef.current = true;
    }
  }, [bonanArchiveStorageKey, bonanDraftStorageKey]);

  const upsertBonanArchive = React.useCallback(
    (draft: ArchivedBonanDraft) => {
      setArchivedBonans((prev) => {
        const filtered = prev.filter((item) => item.id !== draft.id);
        const next = [draft, ...filtered].slice(0, 15);
        try {
          localStorage.setItem(bonanArchiveStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [bonanArchiveStorageKey]
  );

  const removeBonanArchive = React.useCallback(
    (id: string) => {
      setArchivedBonans((prev) => {
        const next = prev.filter((item) => item.id !== id);
        try {
          localStorage.setItem(bonanArchiveStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [bonanArchiveStorageKey]
  );

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const payload: ArchivedBonanDraft = {
      id: activeArchiveIdRef.current || crypto.randomUUID(),
      savedAt: new Date().toISOString(),
      bonanNo,
      editingBonanNo,
      noMesin: bonanNoMesin,
      noSpk: bonanSpk,
      deptId: bonanDeptId,
      receiver: bonanReceiver,
      pic: bonanPic,
      reason: bonanReason,
      lines: bonanLines,
    };
    if (hasBonanContent(payload)) {
      activeArchiveIdRef.current = payload.id;
      latestBonanDraftRef.current = payload;
      justSubmittedBonanRef.current = false;
      try {
        localStorage.setItem(bonanDraftStorageKey, JSON.stringify(payload));
      } catch {
        // ignore storage errors
      }
    } else {
      latestBonanDraftRef.current = null;
      try {
        localStorage.removeItem(bonanDraftStorageKey);
      } catch {
        // ignore storage errors
      }
    }
  }, [
    bonanNo,
    editingBonanNo,
    bonanNoMesin,
    bonanSpk,
    bonanDeptId,
    bonanReceiver,
    bonanPic,
    bonanReason,
    bonanLines,
    bonanDraftStorageKey,
  ]);

  // Auto-archive draft Bonan jika user berpindah halaman / kembali sebelum submit
  useEffect(() => {
    return () => {
      const draft = latestBonanDraftRef.current;
      if (!draft || justSubmittedBonanRef.current || !hasBonanContent(draft)) return;
      try {
        const raw = localStorage.getItem(bonanArchiveStorageKey);
        const existing = raw ? (JSON.parse(raw) as ArchivedBonanDraft[]) : [];
        const list = Array.isArray(existing) ? existing : [];
        const next = [draft, ...list.filter((item) => item.id !== draft.id)].slice(0, 15);
        localStorage.setItem(bonanArchiveStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    };
  }, [bonanArchiveStorageKey]);

  const resetBonanForm = () => {
    setEditingBonanNo(null);
    setBonanLines([makeEmptyLine()]);
    setBonanNoMesin('');
    setBonanSpk('');
    setBonanDeptId('');
    setBonanReceiver('');
    setBonanPic('');
    setBonanReason('');
    setBonanDraftRestored(false);
    setActiveArchiveId(null);
    activeArchiveIdRef.current = null;
    latestBonanDraftRef.current = null;
    try {
      localStorage.removeItem(bonanDraftStorageKey);
    } catch {
      // ignore storage errors
    }
    void getNextBonanNumber().then(setBonanNo);
  };

  const handleArchiveCurrentBonan = () => {
    const draft = latestBonanDraftRef.current;
    if (!draft || !hasBonanContent(draft)) {
      setFeedback({ ok: false, msg: 'Form Bonan masih kosong, belum ada yang perlu diarsipkan.' });
      return;
    }
    upsertBonanArchive({ ...draft, savedAt: new Date().toISOString() });
    resetBonanForm();
    setArchiveListOpen(true);
    setFeedback({ ok: true, msg: 'Draft Bonan berhasil diarsipkan. Anda dapat memulihkannya kapan saja.' });
  };

  const handleRestoreArchivedBonan = (draft: ArchivedBonanDraft) => {
    setEditingBonanNo(draft.editingBonanNo ?? null);
    if (draft.editingBonanNo || draft.bonanNo) setBonanNo(draft.bonanNo);
    setBonanNoMesin(draft.noMesin || '');
    setBonanSpk(draft.noSpk || '');
    setBonanDeptId(draft.deptId || '');
    setBonanReceiver(draft.receiver || '');
    setBonanPic(draft.pic || '');
    setBonanReason(draft.reason || '');
    setBonanLines(draft.lines?.length ? draft.lines : [makeEmptyLine()]);
    setActiveArchiveId(draft.id);
    activeArchiveIdRef.current = draft.id;
    setBonanDraftRestored(true);
    setTab('OUT');
    setFeedback({ ok: true, msg: `Arsip Bonan ${draft.editingBonanNo || draft.bonanNo || ''} dipulihkan.` });
  };

  useEffect(() => {
    if (tab === 'OUT' && permissions.canTransact && !editingBonanNo) {
      void getNextBonanNumber().then(setBonanNo);
    }
  }, [tab, permissions.canTransact, editingBonanNo, getNextBonanNumber]);

  const startEditBonan = (noBonan: string) => {
    const hdr = bonans.find((b) => b.no_bonan === noBonan);
    if (!hdr) {
      setFeedback({ ok: false, msg: `Data Bonan ${noBonan} tidak ditemukan.` });
      return;
    }
    const matchedDept =
      (hdr.department_id && departments.find((d) => d.id === hdr.department_id)?.id) ||
      departments.find((d) => d.name.toLowerCase() === (hdr.department_name || '').toLowerCase())?.id ||
      '';
    setEditingBonanNo(hdr.no_bonan);
    setBonanNo(hdr.no_bonan);
    setBonanNoMesin(hdr.no_mesin || '');
    setBonanSpk(hdr.no_spk || '');
    setBonanDeptId(matchedDept);
    setBonanReceiver(hdr.receiver_name || '');
    setBonanPic(hdr.pic_name || '');
    setBonanReason(hdr.reason || '');
    setBonanLines(
      hdr.items.length > 0
        ? hdr.items.map((it) => ({
            id: crypto.randomUUID(),
            bonanItemId: it.id,
            qtyReturned: it.qty_returned ?? 0,
            materialId: it.material_id,
            rackId: it.rack_id,
            storlocId: it.storloc_id,
            plantCode: it.plant_code || '',
            qty: String(it.qty_out),
          }))
        : [makeEmptyLine('')]
    );
    setFeedback(null);
    setTab('OUT');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditBonan = () => {
    setEditingBonanNo(null);
    setBonanLines([makeEmptyLine('')]);
    setBonanNoMesin('');
    setBonanSpk('');
    setBonanDeptId('');
    setBonanReceiver('');
    setBonanPic('');
    setBonanReason('');
    setFeedback(null);
    void getNextBonanNumber().then(setBonanNo);
  };

  const racksById = useMemo(() => new Map(racks.map((r) => [r.id, r])), [racks]);
  const storlocsById = useMemo(() => new Map(storlocs.map((s) => [s.id, s])), [storlocs]);
  const materialsById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  // Searchable Options
  const materialOptions = useMemo<SearchSelectOption[]>(
    () =>
      materials.map((m) => ({
        value: m.id,
        label: `${m.code} - ${m.name}`,
        sublabel: m.unit,
        badge: m.unit,
        keywords: m.aliases.join(' '),
      })),
    [materials, storlocsById]
  );

  const stocksById = useMemo(() => new Map(stocks.map((s) => [s.id, s])), [stocks]);

  const bonanMaterialOptions = useMemo<SearchSelectOption[]>(() => {
    const stocksByMat = new Map<string, typeof stocks>();
    for (const s of stocks) {
      const list = stocksByMat.get(s.material_id);
      if (list) list.push(s);
      else stocksByMat.set(s.material_id, [s]);
    }

    const opts: SearchSelectOption[] = [];
    for (const m of materials) {
      const matStocks = stocksByMat.get(m.id) ?? [];
      if (matStocks.length === 0) {
        opts.push({
          value: `${m.id}::`,
          label: `${m.code} - ${m.name}`,
          sublabel: `Rak: - • StorLoc: - • Plant: ${m.plant_code || '-'} • Sisa stok: 0 ${m.unit}`,
          badge: `0 ${m.unit}`,
          keywords: `${m.aliases.join(' ')} ${m.plant_code || ''}`,
        });
        continue;
      }

      const sortedStocks = [...matStocks].sort((a, b) => b.qty - a.qty);
      for (const s of sortedStocks) {
        const rk = racksById.get(s.rack_id);
        const sl = storlocsById.get(s.storloc_id);
        opts.push({
          value: `${m.id}::${s.id}`,
          label: `${m.code} - ${m.name}`,
          sublabel: `Rak: ${rk?.code ?? '-'} • StorLoc: ${sl?.code ?? '-'} • Plant: ${s.plant_code || '-'} • Sisa stok: ${s.qty} ${m.unit}`,
          badge: `${s.qty} ${m.unit}`,
          keywords: `${m.aliases.join(' ')} ${rk?.code ?? ''} ${sl?.code ?? ''} ${s.plant_code || ''}`,
        });
      }
    }
    return opts;
  }, [materials, racksById, stocks, storlocsById]);

  const rackOptions = useMemo<SearchSelectOption[]>(
    () =>
      racks.map((r) => ({
        value: r.id,
        label: r.code,
        sublabel: `${r.rack_name} (${r.level})`,
      })),
    [racks]
  );

  const storlocOptions = useMemo<SearchSelectOption[]>(
    () =>
      storlocs.map((s) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      })),
    [storlocs]
  );

  const departmentOptions = useMemo<SearchSelectOption[]>(
    () =>
      departments.map((d) => ({
        value: d.id,
        label: d.name,
      })),
    [departments]
  );

  const plantOptions = useMemo<SearchSelectOption[]>(
    () =>
      plants.map((p) => ({
        value: p.code,
        label: `${p.code} - ${p.name}`,
      })),
    [plants]
  );

  const bonanOptions = useMemo<SearchSelectOption[]>(() => {
    return bonans
      .filter((b) => b.items.some((it) => it.qty_out - it.qty_returned > 0))
      .map((b) => {
        const totalOut = b.items.reduce((s, it) => s + it.qty_out, 0);
        const totalRem = b.items.reduce((s, it) => s + Math.max(0, it.qty_out - it.qty_returned), 0);
        return {
          value: b.no_bonan,
          label: `${b.no_bonan} - ${b.receiver_name}`,
          sublabel: `${b.no_spk ? `SPK: ${b.no_spk} • ` : ''}${b.items.length} jenis material`,
          badge: `Sisa ${totalRem}/${totalOut}`,
        };
      });
  }, [bonans]);

  const selectedBonan = useMemo(() => bonans.find((b) => b.no_bonan === retNoBonan) ?? null, [bonans, retNoBonan]);

  const returnMaterialOptions = useMemo<SearchSelectOption[]>(() => {
    if (!selectedBonan) return [];
    return selectedBonan.items
      .filter((it) => it.qty_out - it.qty_returned > 0)
      .map((it) => {
        const mat = materialsById.get(it.material_id);
        const rk = racksById.get(it.rack_id);
        const rem = it.qty_out - it.qty_returned;
        return {
          value: `${it.material_id}::${it.rack_id}`,
          label: `${mat?.code ?? it.material_id} - ${mat?.name ?? ''}`,
          sublabel: `Rak Asal: ${rk?.code ?? it.rack_id} • ${storlocsById.get(it.storloc_id)?.code ?? '-'}`,
          badge: `Sisa ${rem} ${mat?.unit ?? ''}`,
        };
      });
  }, [materialsById, racksById, selectedBonan, storlocsById]);

  const getAvailableQty = (matId: string, rkId: string, slId?: string, plantCode?: string): number => {
    if (!matId || !rkId) return 0;
    const match = stocks.find(
      (s) =>
        s.material_id === matId &&
        s.rack_id === rkId &&
        (!slId || s.storloc_id === slId) &&
        (!plantCode || (s.plant_code || '').toUpperCase() === plantCode.toUpperCase())
    );
    return match?.qty ?? 0;
  };

  const getJalurQty = (matId: string, slId?: string, plantCode?: string): number => {
    if (!matId || !slId || !plantCode) return 0;
    return stocks
      .filter(
        (s) =>
          s.material_id === matId &&
          s.storloc_id === slId &&
          (s.plant_code || '').toUpperCase() === plantCode.toUpperCase()
      )
      .reduce((sum, s) => sum + s.qty, 0);
  };

  const historyMaterialOptions = useMemo<SearchSelectOption[]>(
    () => [
      { value: '', label: 'Semua Kode Barang' },
      ...materialOptions,
    ],
    [materialOptions]
  );

  const hasActiveHistoryFilters =
    historyTypeFilter !== 'ALL' ||
    historyMaterialFilter !== '' ||
    historyStorlocFilter !== 'ALL' ||
    historySearch.trim() !== '';

  const resetHistoryFilters = () => {
    setHistoryTypeFilter('ALL');
    setHistoryMaterialFilter('');
    setHistoryStorlocFilter('ALL');
    setHistorySearch('');
  };

  const sortedTransactions = useMemo(() => {
    const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    const q = historySearch.trim().toLowerCase();
    const filtered = transactions.filter((t) => {
      if (historyTypeFilter !== 'ALL' && t.tx_type !== historyTypeFilter) return false;
      if (historyMaterialFilter && t.material_id !== historyMaterialFilter) return false;

      const fromRack = t.from_rack_id ? racksById.get(t.from_rack_id) : undefined;
      const toRack = t.to_rack_id ? racksById.get(t.to_rack_id) : undefined;
      const fromStorlocId = t.from_storloc_id || fromRack?.storloc_id || '';
      const toStorlocId = t.to_storloc_id || toRack?.storloc_id || '';

      if (
        historyStorlocFilter !== 'ALL' &&
        fromStorlocId !== historyStorlocFilter &&
        toStorlocId !== historyStorlocFilter
      ) {
        return false;
      }

      if (q) {
        const mat = materialsById.get(t.material_id);
        const fromStorloc = storlocsById.get(fromStorlocId);
        const toStorloc = storlocsById.get(toStorlocId);
        const haystack = [
          mat?.code,
          mat?.name,
          mat?.aliases?.join(' '),
          t.material_id,
          t.tx_type,
          t.no_bonan,
          t.no_mesin,
          t.no_spk,
          t.department_name,
          t.receiver_name,
          t.pic_name,
          t.operator_name,
          t.operator_nik,
          t.reason,
          t.plant_code,
          fromRack?.code,
          toRack?.code,
          fromStorloc?.code,
          fromStorloc?.name,
          toStorloc?.code,
          toStorloc?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
    return [...filtered].sort((a, b) => {
      if (historySort === 'oldest') return Date.parse(a.created_at) - Date.parse(b.created_at);
      if (historySort === 'qty-desc') return b.qty - a.qty;
      if (historySort === 'qty-asc') return a.qty - b.qty;
      if (historySort === 'code-asc') {
        const codeA = materialsById.get(a.material_id)?.code ?? a.material_id;
        const codeB = materialsById.get(b.material_id)?.code ?? b.material_id;
        return collator.compare(codeA, codeB);
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
  }, [
    historyMaterialFilter,
    historySearch,
    historySort,
    historyStorlocFilter,
    historyTypeFilter,
    materialsById,
    racksById,
    storlocsById,
    transactions,
  ]);

  const recentOutMachines = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const tx of sortedTransactions) {
      if (tx.tx_type !== 'OUT' || !tx.no_mesin) continue;
      const val = tx.no_mesin.trim();
      if (!val || seen.has(val)) continue;
      seen.add(val);
      list.push(val);
      if (list.length >= 4) break;
    }
    return list;
  }, [sortedTransactions]);

  const recentOutDepts = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string }[] = [];
    for (const tx of sortedTransactions) {
      if (tx.tx_type !== 'OUT' || !tx.department_name) continue;
      const depName = tx.department_name.trim();
      if (!depName || seen.has(depName)) continue;
      const match = departments.find((d) => d.name.toLowerCase() === depName.toLowerCase());
      if (!match) continue;
      seen.add(depName);
      list.push({ id: match.id, name: match.name });
      if (list.length >= 4) break;
    }
    return list;
  }, [departments, sortedTransactions]);

  if (pageAccess.transactions === 'none' || !currentUser) {
    return (
      <ClayCard padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-[#FFF5D9] text-[#7A4B00]">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0B5E3B]">Transaksi Tidak Diizinkan</h2>
        <p className="text-xs text-[#4C6B5D]">
          Akun Anda tidak memiliki izin akses halaman Transaksi.
        </p>
        <ClayButton variant="primary" fullWidth onClick={() => void logoutToAuthScreen()}>
          Masuk dengan NIK
        </ClayButton>
      </ClayCard>
    );
  }

  const tabs: { id: typeof tab; label: string; icon: React.ReactNode; hidden?: boolean }[] = [
    { id: 'IN', label: 'Goods Receipt', icon: <Plus className="h-4 w-4" />, hidden: isReadOnlyTx },
    { id: 'OUT', label: 'Bonan', icon: <ClipboardList className="h-4 w-4" />, hidden: isReadOnlyTx },
    { id: 'MUTATION', label: 'Mutasi', icon: <ArrowLeftRight className="h-4 w-4" />, hidden: isReadOnlyTx },
    { id: 'RETURN', label: 'Return', icon: <RotateCcw className="h-4 w-4" />, hidden: isReadOnlyTx },
    { id: 'ADJUST', label: 'Adjust', icon: <ShieldAlert className="h-4 w-4" />, hidden: isReadOnlyTx || !permissions.canAdjust },
    { id: 'OPNAME', label: 'Opname', icon: <CheckCircle2 className="h-4 w-4" />, hidden: isReadOnlyTx || !permissions.canAdjust },
    { id: 'HISTORY', label: 'Riwayat', icon: <History className="h-4 w-4" /> },
  ];

  const applyRackSelection = (
    setter: React.Dispatch<React.SetStateAction<LineDraft[]>>,
    lineId: string,
    rackId: string
  ) => {
    setter((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              rackId,
            }
          : l
      )
    );
  };

  const applyMaterialSelection = (
    setter: React.Dispatch<React.SetStateAction<LineDraft[]>>,
    lineId: string,
    materialId: string,
    autoFillPath = true
  ) => {
    const mat = materialsById.get(materialId);
    setter((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              materialId,
              storlocId: autoFillPath ? l.storlocId || mat?.default_storloc_id || '' : l.storlocId,
              plantCode: autoFillPath ? mat?.plant_code || l.plantCode : l.plantCode,
            }
          : l
      )
    );
  };

  const applyBonanMaterialSelection = (
    setter: React.Dispatch<React.SetStateAction<LineDraft[]>>,
    lineId: string,
    selectedValue: string
  ) => {
    const [materialId, stockId] = selectedValue.split('::');
    const mat = materialsById.get(materialId);
    const stk = stockId ? stocksById.get(stockId) : undefined;
    setter((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              materialId: materialId || '',
              rackId: stk ? stk.rack_id : l.rackId,
              storlocId: stk ? stk.storloc_id : mat?.default_storloc_id || l.storlocId,
              plantCode: stk ? stk.plant_code : mat?.plant_code || l.plantCode,
            }
          : l
      )
    );
  };

  const getBonanSelectedValue = (line: LineDraft): string => {
    if (!line.materialId) return '';
    const exact = stocks.find(
      (s) =>
        s.material_id === line.materialId &&
        s.rack_id === line.rackId &&
        s.storloc_id === line.storlocId &&
        (s.plant_code || '').toUpperCase() === (line.plantCode || '').toUpperCase()
    );
    if (exact) return `${line.materialId}::${exact.id}`;
    const first = stocks.find((s) => s.material_id === line.materialId);
    return first ? `${line.materialId}::${first.id}` : `${line.materialId}::`;
  };

  const handleScanPicked = (res: ScanResult) => {
    if (!scanTarget) return;

    if (scanTarget.mode === 'mut_to_rack') {
      if (res.kind === 'rack') {
        setMutToRackId(res.rack.id);
        setFeedback({ ok: true, msg: `Rak tujuan mutasi diisi otomatis: ${res.rack.code}` });
      }
      return;
    }

    if (res.kind !== 'label') {
      if (res.kind === 'rack' && (scanTarget.mode === 'bonan' || scanTarget.mode === 'in')) {
        const setter = scanTarget.mode === 'in' ? setInLines : setBonanLines;
        applyRackSelection(setter, scanTarget.lineId, res.rack.id);
      }
      return;
    }

    const lbl = res.label;
    const fallbackRack = lbl.rack_id || racks.find((r) => r.storloc_id === lbl.storloc_id)?.id || '';

    if (scanTarget.mode === 'mut_label') {
      setMutMatId(lbl.material_id);
      setMutFromRackId(fallbackRack);
      setMutStorlocId(lbl.storloc_id);
      setMutPlantCode(lbl.plant_code);
      setMutQty(String(lbl.qty));
      setFeedback({ ok: true, msg: `Data Mutasi diisi dari Label QR ${lbl.material_code}.` });
      return;
    }

    if (scanTarget.mode === 'return') {
      if (!selectedBonan) {
        setFeedback({ ok: false, msg: 'Pilih No Bonan terlebih dahulu sebelum scan Return.' });
        return;
      }
      const matchItem = selectedBonan.items.find((it) => it.material_id === lbl.material_id);
      if (!matchItem) {
        setFeedback({ ok: false, msg: `Material ${lbl.material_code} tidak ada di No Bonan ${selectedBonan.no_bonan}.` });
        return;
      }
      setRetLines((prev) =>
        prev.map((l) =>
          l.id === scanTarget.lineId
            ? {
                ...l,
                materialId: matchItem.material_id,
                rackId: matchItem.rack_id,
                storlocId: matchItem.storloc_id,
                plantCode: matchItem.plant_code,
                qty: String(Math.min(lbl.qty, matchItem.qty_out - matchItem.qty_returned)),
              }
            : l
        )
      );
      setFeedback({ ok: true, msg: `Return diisi dari Label QR ${lbl.material_code}.` });
      return;
    }

    const targetLineId = scanTarget.lineId;
    const setter =
      scanTarget.mode === 'in' ? setInLines : scanTarget.mode === 'bonan' ? setBonanLines : setAdjLines;
    setter((prev) =>
      prev.map((l) =>
        l.id === targetLineId
          ? {
              ...l,
              materialId: lbl.material_id,
              rackId: fallbackRack,
              storlocId: lbl.storloc_id,
              plantCode: lbl.plant_code,
              qty: String(lbl.qty),
            }
          : l
      )
    );
    setFeedback({ ok: true, msg: `Form diisi otomatis dari Label QR (${lbl.material_code}).` });
  };

  const validateLines = (lines: LineDraft[], mode: 'in' | 'bonan' | 'adjust'): string | null => {
    if (lines.length === 0) return 'Minimal 1 baris material wajib diisi.';
    const rackLabel = mode === 'bonan' ? 'Rak Asal' : mode === 'adjust' ? 'Target Rak' : 'Rak Tujuan';
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const missing: string[] = [];
      if (!line.materialId.trim()) missing.push('Kode Barang');
      if (!line.rackId.trim()) missing.push(rackLabel);
      if (!line.storlocId.trim()) missing.push('StorLoc');
      if (!line.plantCode.trim()) missing.push('Plant');
      if (line.qty.trim() === '') missing.push('Qty');
      if (missing.length > 0) {
        return `Baris Material #${i + 1}: ${missing.join(', ')} wajib diisi.`;
      }
      const qty = Number(line.qty);
      if (mode === 'adjust' || mode === 'in') {
        if (!Number.isInteger(qty) || qty < 0) {
          return `Baris Material #${i + 1}: ${mode === 'adjust' ? 'Qty Baru' : 'Qty'} harus berupa angka bulat minimal 0.`;
        }
      } else if (!Number.isInteger(qty) || qty <= 0) {
        return `Baris Material #${i + 1}: Qty harus berupa angka bulat lebih dari 0.`;
      } else if (mode === 'bonan' && line.qtyReturned && qty < line.qtyReturned) {
        return `Baris Material #${i + 1}: Qty tidak boleh kurang dari jumlah yang sudah diretur (${line.qtyReturned}).`;
      }
    }
    return null;
  };

  const duplicateLine = (
    setLines: React.Dispatch<React.SetStateAction<LineDraft[]>>,
    lineId: string
  ) => {
    setLines((prev) => {
      const idx = prev.findIndex((item) => item.id === lineId);
      if (idx === -1) return prev;
      const source = prev[idx];
      const copy: LineDraft = {
        id: crypto.randomUUID(),
        materialId: source.materialId,
        rackId: source.rackId,
        storlocId: source.storlocId,
        plantCode: source.plantCode,
        qty: source.qty,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const renderMultiItemRows = (
    mode: 'in' | 'bonan' | 'adjust',
    lines: LineDraft[],
    setLines: React.Dispatch<React.SetStateAction<LineDraft[]>>
  ) => (
    <div className="space-y-3">
      {lines.map((line, idx) => {
        const available = getAvailableQty(line.materialId, line.rackId, line.storlocId, line.plantCode);
        const jalurTotal = getJalurQty(line.materialId, line.storlocId, line.plantCode);
        const jalurStorloc = storlocsById.get(line.storlocId);
        const mat = materialsById.get(line.materialId);
        return (
          <div key={line.id} className="min-w-0 space-y-3 rounded-3xl border border-[#A7D7C5]/80 bg-[#F5FBF8] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                Material #{idx + 1}
              </span>
              <div className="flex items-center gap-2">
                <ClayButton
                  variant="mint"
                  onClick={() => setScanTarget({ mode, lineId: line.id })}
                  className="min-h-[44px] px-3 text-xs"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Scan Label Material QR
                </ClayButton>
                <button
                  type="button"
                  onClick={() => duplicateLine(setLines, line.id)}
                  className="flex h-11 min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#A7D7C5] bg-white px-3 text-xs font-bold text-[#0B5E3B] transition-colors hover:bg-[#E8F6F0] active:bg-[#D4EFE4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5E3B]"
                  aria-label={`Duplikat baris material #${idx + 1}`}
                  title="Duplikat baris material"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Duplikat</span>
                </button>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-[#FDECEC] text-[#C62828] transition-colors hover:bg-[#FAD4D4] active:bg-[#F5B7B7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C62828]"
                    aria-label={`Hapus baris material #${idx + 1}`}
                    title="Hapus baris material"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {mode === 'bonan' ? (
                <>
                  <ClaySearchSelect
                    label="Kode Barang (Wajib)"
                    placeholder="Cari kode / nama / alias..."
                    value={getBonanSelectedValue(line)}
                    options={bonanMaterialOptions}
                    onChange={(v) => applyBonanMaterialSelection(setLines, line.id, v)}
                  />
                  <ClaySearchSelect
                    label="Pilih Rak Asal (Wajib)"
                    placeholder="Cari & pilih Rak Asal..."
                    value={line.rackId}
                    options={rackOptions}
                    onChange={(v) => applyRackSelection(setLines, line.id, v)}
                  />
                </>
              ) : (
                <>
                  <ClaySearchSelect
                    label="Kode Barang (Wajib)"
                    placeholder="Cari kode / nama / alias..."
                    value={line.materialId}
                    options={materialOptions}
                    onChange={(v) => applyMaterialSelection(setLines, line.id, v, mode !== 'in')}
                  />
                  <ClaySearchSelect
                    label={mode === 'adjust' ? 'Pilih Target Rak (Wajib)' : 'Pilih Rak Tujuan (Wajib)'}
                    placeholder="Cari & pilih Rak..."
                    value={line.rackId}
                    options={rackOptions}
                    onChange={(v) => applyRackSelection(setLines, line.id, v)}
                  />
                </>
              )}

              <ClaySearchSelect
                label="StorLoc (Wajib)"
                placeholder="Cari & pilih StorLoc..."
                value={line.storlocId}
                options={storlocOptions}
                onChange={(v) =>
                  setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, storlocId: v } : l)))
                }
              />
              <ClaySearchSelect
                label="Plant (Wajib)"
                placeholder="Cari & pilih Plant..."
                value={line.plantCode}
                options={plantOptions}
                onChange={(v) =>
                  setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, plantCode: v } : l)))
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              {line.materialId ? (
                <div className="space-y-0.5 rounded-2xl bg-white px-3.5 py-2 text-xs font-bold text-[#0B5E3B]">
                  <p>
                    Stok rak ini:{' '}
                    <span className="text-base font-extrabold text-[#2E7D32]">
                      {available} {mat?.unit ?? ''}
                    </span>
                  </p>
                  <p className="text-[11px] font-semibold text-[#4C6B5D]">
                    Stok jalur ({jalurStorloc?.code ?? '-'} • {line.plantCode || '-'}):{' '}
                    <strong className="text-[#0B5E3B]">
                      {jalurTotal} {mat?.unit ?? ''}
                    </strong>
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/70 px-3.5 py-2.5 text-xs font-medium text-[#4C6B5D]">
                  Pilih material terlebih dahulu untuk melihat stok rak &amp; jalur.
                </div>
              )}
              <ClayInput
                label={mode === 'bonan' ? 'Jumlah Qty Keluar (Wajib)' : mode === 'adjust' ? 'Qty Baru (Adjust) (Wajib)' : 'Qty (Wajib)'}
                type="number"
                required
                min={mode === 'adjust' || mode === 'in' ? 0 : 1}
                value={line.qty}
                onChange={(e) =>
                  setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, qty: e.target.value } : l)))
                }
              />
            </div>
            {mode === 'in' && line.qty.trim() !== '' && Number(line.qty) === 0 && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-2xl border border-[#F2C97D] bg-[#FFF5D9] px-3.5 py-2 text-xs font-bold text-[#7A4B00]"
              >
                Peringatan: Qty diisi 0. Saldo stok tidak akan bertambah, namun kartu stok pada rak &amp; jalur ini tetap tercatat.
              </div>
            )}
          </div>
        );
      })}

      <ClayButton
        variant="white"
        fullWidth
        onClick={() => setLines((prev) => [...prev, makeEmptyLine('')])}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Tambahkan Material
      </ClayButton>
    </div>
  );

  const operatorReadonlyBanner = (labelText = 'Nama Operator Pelaksana') => (
    <div className="flex items-center justify-between rounded-2xl bg-[#E8F6F0] px-4 py-3 text-xs text-[#0B5E3B]">
      <span className="flex items-center gap-2 font-bold">
        <UserCheck className="h-4 w-4" />
        {labelText}:
      </span>
      <span className="font-extrabold">
        {currentUser.name} (NIK {currentUser.nik})
      </span>
    </div>
  );

  const mutAvailable = getAvailableQty(mutMatId, mutFromRackId, mutStorlocId, mutPlantCode);
  const mutSelectedMat = materialsById.get(mutMatId);

  return (
    <div className="space-y-4">
      <ClayCard variant="dark" padding="md" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-white">Transaksi Stok Gudang</h1>
          <p className="text-xs text-[#D4EFE4]">
            Multi-item, scan QR langsung isi form, & operator otomatis tercatat dari profil login
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isReadOnlyTx && (
            <span className="rounded-full bg-[#FFF5D9] px-3 py-1 text-xs font-extrabold text-[#7A4B00]">
              Mode Read Only
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-[#A7D7C5]">
            <UserCheck className="h-3.5 w-3.5" />
            {currentUser.name} ({currentUser.role.toUpperCase()})
          </span>
        </div>
      </ClayCard>

      {/* Panel Antrean Transaksi Lokal (tampil otomatis jika ada transaksi tersimpan offline) */}
      <OfflineQueuePanel hideWhenEmpty compact />

      {/* Tab Transaksi */}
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
              }}
              className="px-2 text-xs"
            >
              {t.icon}
              {t.label}
            </ClayButton>
          ))}
      </div>

      {/* Notifikasi simpan & peringatan tampil via Gooey Drop global */}

      {/* 1. GOODS RECEIPT */}
      {tab === 'IN' && (
        <ClayCard className="space-y-4">
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const lineErr = validateLines(inLines, 'in');
              if (lineErr) {
                setFeedback({ ok: false, msg: lineErr });
                return;
              }
              const zeroQtyCount = inLines.filter((l) => Number(l.qty) === 0).length;
              const ok = await confirmAction({
                title: zeroQtyCount > 0 ? 'Peringatan: Qty 0 pada Goods Receipt' : 'Konfirmasi Goods Receipt (IN)',
                message:
                  zeroQtyCount > 0
                    ? `Peringatan: terdapat ${zeroQtyCount} baris material dengan Qty 0 (saldo stok tidak bertambah). Tetap simpan transaksi Goods Receipt untuk ${inLines.length} baris material?`
                    : `Simpan transaksi penambahan stok untuk ${inLines.length} baris material?`,
                confirmLabel: zeroQtyCount > 0 ? 'Ya, Tetap Simpan' : 'Ya, Simpan IN',
                danger: false,
              });
              if (!ok) return;
              setSubmitting(true);
              const res = await submitBatchIn(
                inLines.map((l) => ({
                  materialId: l.materialId,
                  rackId: l.rackId,
                  storlocId: l.storlocId,
                  plantCode: l.plantCode,
                  qty: Number(l.qty),
                })),
                ''
              );
              setSubmitting(false);
              if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan.' });
              else {
                setInLines([makeEmptyLine('')]);
                setFeedback({ ok: true, msg: 'Transaksi Goods Receipt berhasil dicatat.' });
              }
            }}
          >
            {renderMultiItemRows('in', inLines, setInLines)}
            {operatorReadonlyBanner()}
            <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan Goods Receipt'}
            </ClayButton>
          </form>
        </ClayCard>
      )}

      {/* 2. BONAN (Pengganti Kurangi) */}
      {tab === 'OUT' && (
        <ClayCard className="space-y-4">
          {bonanDraftRestored && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2E7D32]/30 bg-[#E8F6F0] px-3.5 py-2.5 text-xs text-[#0B5E3B]">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-bold">Draft Bonan terakhir dipulihkan otomatis.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleArchiveCurrentBonan}
                  className="min-h-[36px] rounded-xl bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0B5E3B] shadow-2xs"
                >
                  Arsipkan &amp; Baru
                </button>
                <button
                  type="button"
                  onClick={resetBonanForm}
                  className="min-h-[36px] rounded-xl bg-[#FDECEC] px-2.5 py-1 text-[11px] font-extrabold text-[#C62828]"
                >
                  Reset Form
                </button>
              </div>
            </div>
          )}

          {archivedBonans.length > 0 && (
            <div className="rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8] px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setArchiveListOpen((v) => !v)}
                  className="flex min-h-[36px] items-center gap-2 font-extrabold text-[#0B5E3B]"
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Arsip Bonan Tersimpan ({archivedBonans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveListOpen((v) => !v)}
                  className="min-h-[36px] rounded-xl bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0B5E3B]"
                >
                  {archiveListOpen ? 'Tutup' : 'Lihat Arsip'}
                </button>
              </div>
              {archiveListOpen && (
                <div className="mt-2.5 space-y-2 border-t border-[#A7D7C5]/50 pt-2.5">
                  {archivedBonans.map((arc) => {
                    const itemCount = arc.lines.filter((l) => l.materialId).length || arc.lines.length;
                    const savedLabel = new Date(arc.savedAt).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={arc.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-extrabold text-[#0B5E3B]">
                            {arc.editingBonanNo ? `Edit ${arc.editingBonanNo}` : arc.bonanNo || 'Draft Bonan'}
                            {arc.receiver ? ` • ${arc.receiver}` : ''}
                            {arc.noMesin ? ` • Mesin: ${arc.noMesin}` : ''}
                          </p>
                          <p className="text-[11px] text-[#4C6B5D]">
                            {itemCount} baris material • Disimpan {savedLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestoreArchivedBonan(arc)}
                            className="min-h-[36px] rounded-lg bg-[#E8F6F0] px-2.5 py-1 text-[11px] font-extrabold text-[#0B5E3B]"
                          >
                            Pulihkan
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBonanArchive(arc.id)}
                            aria-label="Hapus arsip bonan"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FDECEC] text-[#C62828]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {editingBonanNo ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F59E0B]/50 bg-[#FFF5D9] px-4 py-3 text-xs text-[#7A4B00]">
              <div>
                <p className="font-extrabold uppercase tracking-wide">Mode Edit Bonan: {editingBonanNo}</p>
                <p className="mt-0.5 text-[11px]">
                  Perubahan jumlah atau material akan otomatis merekonsiliasi saldo stok gudang.
                </p>
              </div>
              <button
                type="button"
                onClick={cancelEditBonan}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#7A4B00]/30 bg-white px-3.5 py-2 text-xs font-extrabold text-[#7A4B00] transition hover:bg-[#FEF3C7]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Batal Edit
              </button>
            </div>
          ) : permissions.canTransact && bonans.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <label htmlFor="edit-bonan-select" className="block font-extrabold text-[#0B5E3B]">
                  Perlu revisi Bonan yang sudah OUT?
                </label>
                <p className="text-[11px] text-[#4C6B5D]">Pilih nomor Bonan di sini atau klik Edit pada tab Riwayat.</p>
              </div>
              <select
                id="edit-bonan-select"
                value=""
                onChange={(e) => {
                  if (e.target.value) startEditBonan(e.target.value);
                }}
                className="clay-input min-h-[44px] sm:w-64 px-3 py-2 text-xs font-bold text-[#0B5E3B]"
              >
                <option value="">-- Edit Bonan Sebelumnya --</option>
                {bonans.slice(0, 50).map((b) => (
                  <option key={b.no_bonan} value={b.no_bonan}>
                    {b.no_bonan} - {b.receiver_name} ({b.items.length} item)
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const missingBonan: string[] = [];
              if (!bonanNoMesin.trim()) missingBonan.push('No Mesin');
              if (!bonanDeptId.trim()) missingBonan.push('Departement');
              if (!bonanReceiver.trim()) missingBonan.push('Penerima');
              if (!bonanPic.trim()) missingBonan.push('Penanggung Jawab');
              if (!bonanReason.trim()) missingBonan.push('Alasan Pengambilan');
              if (missingBonan.length > 0) {
                setFeedback({ ok: false, msg: `${missingBonan.join(', ')} wajib diisi (hanya No SPK yang opsional).` });
                return;
              }
              const lineErr = validateLines(bonanLines, 'bonan');
              if (lineErr) {
                setFeedback({ ok: false, msg: lineErr });
                return;
              }
              const isEdit = Boolean(editingBonanNo);
              const ok = await confirmAction({
                title: isEdit ? `Konfirmasi Edit Bonan ${editingBonanNo}` : 'Konfirmasi Transaksi Bonan (OUT)',
                message: isEdit
                  ? `Simpan perubahan Bonan ${editingBonanNo} (${bonanLines.length} baris material)? Saldo stok akan direkonsiliasi otomatis.`
                  : `Simpan Bonan keluar untuk ${bonanLines.length} baris material (Penerima: ${bonanReceiver || '-'})?`,
                confirmLabel: isEdit ? 'Ya, Simpan Perubahan' : 'Ya, Simpan Bonan',
                danger: false,
              });
              if (!ok) return;
              setSubmitting(true);
              const selectedDept = departments.find((d) => d.id === bonanDeptId);
              const payload = {
                noMesin: bonanNoMesin,
                noSpk: bonanSpk,
                departmentId: bonanDeptId || undefined,
                departmentName: selectedDept?.name,
                receiverName: bonanReceiver,
                picName: bonanPic,
                reason: bonanReason,
                items: bonanLines.map((l) => ({
                  bonanItemId: l.bonanItemId,
                  materialId: l.materialId,
                  rackId: l.rackId,
                  storlocId: l.storlocId,
                  plantCode: l.plantCode,
                  qty: Number(l.qty),
                })),
              };
              const res = editingBonanNo
                ? await updateBonan(editingBonanNo, payload)
                : await submitBonan(payload);
              setSubmitting(false);
              if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Gagal menyimpan Bonan.' });
              else {
                const editedNo = editingBonanNo;
                justSubmittedBonanRef.current = true;
                if (activeArchiveId) removeBonanArchive(activeArchiveId);
                resetBonanForm();
                setFeedback({
                  ok: true,
                  msg: editedNo
                    ? `Perubahan Bonan ${res.noBonan ?? editedNo} berhasil disimpan & stok direkonsiliasi.`
                    : `Bonan ${res.noBonan} berhasil disimpan & stok berkurang.`,
                });
              }
            }}
          >
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <div className="rounded-2xl bg-[#E8F6F0] px-4 py-3">
                <p className="text-[11px] font-bold uppercase text-[#4C6B5D]">No Bonan (Otomatis ddmmyynobon)</p>
                <p className="font-mono text-lg font-extrabold text-[#0B5E3B]">{bonanNo || 'Memuat...'}</p>
              </div>
              <div className="space-y-1.5">
                <ClayInput
                  label="No Mesin (Wajib)"
                  required
                  placeholder='Isi nomor mesin jika tidak ada isi "-"'
                  value={bonanNoMesin}
                  onChange={(e) => setBonanNoMesin(e.target.value)}
                />
                {recentOutMachines.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase text-[#4C6B5D]">Terakhir:</span>
                    {recentOutMachines.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBonanNoMesin(m)}
                        className={`min-h-[36px] rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                          bonanNoMesin === m ? 'bg-[#0B5E3B] text-white' : 'bg-[#E8F6F0] text-[#0B5E3B] hover:bg-[#D4EFE4]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ClayInput
                label="No SPK (Opsional)"
                placeholder="Contoh: SPK-2612-104"
                value={bonanSpk}
                onChange={(e) => setBonanSpk(e.target.value)}
              />
              <div className="space-y-1.5">
                <ClaySearchSelect
                  label="Departement (Wajib)"
                  placeholder="Cari & pilih Departement..."
                  value={bonanDeptId}
                  options={departmentOptions}
                  onChange={setBonanDeptId}
                />
                {recentOutDepts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase text-[#4C6B5D]">Terakhir:</span>
                    {recentOutDepts.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setBonanDeptId(d.id)}
                        className={`min-h-[36px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          bonanDeptId === d.id ? 'bg-[#0B5E3B] text-white' : 'bg-[#E8F6F0] text-[#0B5E3B] hover:bg-[#D4EFE4]'
                        }`}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {renderMultiItemRows('bonan', bonanLines, setBonanLines)}

            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ClayInput
                label="Penerima (Wajib)"
                required
                placeholder="Nama penerima sparepart..."
                value={bonanReceiver}
                onChange={(e) => setBonanReceiver(e.target.value)}
              />
              <ClayInput
                label="Penanggung Jawab (Wajib)"
                required
                placeholder="Nama penanggung jawab / leader..."
                value={bonanPic}
                onChange={(e) => setBonanPic(e.target.value)}
              />
            </div>

            <ClayTextarea
              label="Alasan Pengambilan (Wajib)"
              required
              placeholder="Keperluan line / mesin..."
              value={bonanReason}
              onChange={(e) => setBonanReason(e.target.value)}
            />
            {operatorReadonlyBanner()}
            <div className="flex flex-col gap-2 sm:flex-row">
              <ClayButton
                type="button"
                variant="mint"
                size="lg"
                onClick={handleArchiveCurrentBonan}
                disabled={submitting}
                className="sm:w-48"
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                Arsipkan Draft
              </ClayButton>
              <ClayButton type="submit" variant="dark" fullWidth size="lg" disabled={submitting}>
                {submitting
                  ? editingBonanNo
                    ? 'Menyimpan Perubahan...'
                    : 'Menyimpan Bonan...'
                  : editingBonanNo
                  ? `Simpan Perubahan Bonan ${editingBonanNo}`
                  : 'Simpan Transaksi Bonan'}
              </ClayButton>
            </div>
          </form>
        </ClayCard>
      )}

      {/* 3. MUTASI */}
      {tab === 'MUTATION' && (
        <ClayCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase text-[#0B5E3B]">Pindah Stok Antar Rak</p>
            <ClayButton variant="mint" onClick={() => setScanTarget({ mode: 'mut_label' })} className="min-h-[42px] px-3 text-xs">
              <QrCode className="h-4 w-4" />
              Scan Label Material QR
            </ClayButton>
          </div>

          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const missingMut: string[] = [];
              if (!mutMatId.trim()) missingMut.push('Kode Barang');
              if (!mutStorlocId.trim()) missingMut.push('StorLoc');
              if (!mutPlantCode.trim()) missingMut.push('Plant');
              if (!mutFromRackId.trim()) missingMut.push('Rak Asal');
              if (!mutToRackId.trim()) missingMut.push('Rak Tujuan');
              if (!mutQty.trim()) missingMut.push('Jumlah Qty Mutasi');
              if (!mutReason.trim()) missingMut.push('Alasan Mutasi');
              if (missingMut.length > 0) {
                setFeedback({ ok: false, msg: `${missingMut.join(', ')} wajib diisi.` });
                return;
              }
              const parsedMutQty = Number(mutQty);
              if (!Number.isInteger(parsedMutQty) || parsedMutQty <= 0) {
                setFeedback({ ok: false, msg: 'Jumlah Qty Mutasi harus berupa angka bulat lebih dari 0.' });
                return;
              }
              const targetStorlocId = racksById.get(mutToRackId)?.storloc_id ?? mutStorlocId;
              if (mutFromRackId === mutToRackId && mutStorlocId === targetStorlocId) {
                setFeedback({ ok: false, msg: 'Rak asal dan rak tujuan mutasi tidak boleh sama.' });
                return;
              }
              const ok = await confirmAction({
                title: 'Konfirmasi Mutasi Stok',
                message: `Pindahkan ${mutQty} unit barang dari rak asal ke rak tujuan?`,
                confirmLabel: 'Ya, Mutasi',
                danger: false,
              });
              if (!ok) return;
              setSubmitting(true);
              const res = await submitMutation({
                materialId: mutMatId,
                fromRackId: mutFromRackId,
                fromStorlocId: mutStorlocId,
                toRackId: mutToRackId,
                toStorlocId: racksById.get(mutToRackId)?.storloc_id ?? mutStorlocId,
                plantCode: mutPlantCode,
                qty: Number(mutQty),
                reason: mutReason,
              });
              setSubmitting(false);
              if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Mutasi gagal.' });
              else {
                setMutQty('1');
                setMutReason('');
                setFeedback({ ok: true, msg: 'Mutasi stok antar rak berhasil dicatat.' });
              }
            }}
          >
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ClaySearchSelect
                label="Kode Barang (Wajib)"
                value={mutMatId}
                options={materialOptions}
                onChange={(v) => {
                  setMutMatId(v);
                  const mat = materialsById.get(v);
                  if (mat) {
                    setMutStorlocId(mat.default_storloc_id);
                    setMutPlantCode(mat.plant_code);
                  }
                }}
              />
              <ClaySearchSelect label="StorLoc (Wajib)" value={mutStorlocId} options={storlocOptions} onChange={setMutStorlocId} />
              <ClaySearchSelect label="Plant (Wajib)" value={mutPlantCode} options={plantOptions} onChange={setMutPlantCode} />
              <div>
                <ClaySearchSelect
                  label="Rak Asal (Wajib)"
                  value={mutFromRackId}
                  options={rackOptions}
                  onChange={(v) => {
                    setMutFromRackId(v);
                    const rk = racksById.get(v);
                    if (rk) setMutStorlocId(rk.storloc_id);
                  }}
                />
                {/* Stok tersedia ditampilkan di bawah form Rak Asal */}
                <p className="mt-1.5 rounded-xl bg-[#E8F6F0] px-3 py-1.5 text-xs font-bold text-[#0B5E3B]">
                  Stok tersedia di Rak Asal:{' '}
                  <strong className="text-[#2E7D32]">
                    {mutAvailable} {mutSelectedMat?.unit ?? ''}
                  </strong>
                </p>
              </div>
            </div>

            {/* Rak Tujuan + Tombol Scan Rak Tujuan di sebelah kanan form */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#0B5E3B]">
                Rak Tujuan (Wajib)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <div className="flex-1">
                  <ClaySearchSelect
                    placeholder="Cari & pilih Rak Tujuan..."
                    value={mutToRackId}
                    options={rackOptions}
                    onChange={setMutToRackId}
                  />
                </div>
                <ClayButton
                  variant="dark"
                  onClick={() => setScanTarget({ mode: 'mut_to_rack' })}
                  className="shrink-0 px-4 text-xs"
                >
                  <QrCode className="h-4 w-4" />
                  Scan Rak Tujuan
                </ClayButton>
              </div>
            </div>

            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ClayInput label="Jumlah Qty Mutasi (Wajib)" required type="number" min={1} value={mutQty} onChange={(e) => setMutQty(e.target.value)} />
              <ClayInput
                label="Alasan Mutasi (Wajib)"
                required
                placeholder="Contoh: Penataan ulang rak fast-moving"
                value={mutReason}
                onChange={(e) => setMutReason(e.target.value)}
              />
            </div>

            {operatorReadonlyBanner()}
            <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan Mutasi Stok'}
            </ClayButton>
          </form>
        </ClayCard>
      )}

      {/* 4. RETURN (dari No Bonan) */}
      {tab === 'RETURN' && (
        <ClayCard className="space-y-4">
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const ok = await confirmAction({
                title: 'Konfirmasi Return Bonan',
                message: `Simpan pengembalian ${retLines.length} baris material untuk No Bonan ${retNoBonan || '-'}?`,
                confirmLabel: 'Ya, Simpan Return',
                danger: false,
              });
              if (!ok) return;
              setSubmitting(true);
              const res = await submitReturn({
                noBonan: retNoBonan,
                reason: retReason,
                items: retLines.map((l) => ({
                  materialId: l.materialId,
                  rackId: l.rackId,
                  storlocId: l.storlocId,
                  plantCode: l.plantCode,
                  qty: Number(l.qty),
                })),
              });
              setSubmitting(false);
              if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Return gagal disimpan.' });
              else {
                setRetLines([makeEmptyLine()]);
                setRetReason('');
                setRetNoBonan('');
                setFeedback({ ok: true, msg: 'Return produksi berhasil dikembalikan ke rak asal Bonan.' });
              }
            }}
          >
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ClaySearchSelect
                label="Pilih No Bonan"
                placeholder="Cari & pilih No Bonan..."
                value={retNoBonan}
                options={bonanOptions}
                onChange={(val) => {
                  setRetNoBonan(val);
                  const bn = bonans.find((b) => b.no_bonan === val);
                  if (bn && bn.items.length > 0) {
                    const first = bn.items.find((it) => it.qty_out - it.qty_returned > 0) ?? bn.items[0];
                    setRetLines([
                      {
                        id: crypto.randomUUID(),
                        materialId: first.material_id,
                        rackId: first.rack_id,
                        storlocId: first.storloc_id,
                        plantCode: first.plant_code,
                        qty: '1',
                      },
                    ]);
                  }
                }}
              />
              <div className="rounded-2xl bg-[#E8F6F0] px-4 py-3 text-xs">
                <p className="font-bold uppercase text-[#4C6B5D]">No SPK (Otomatis dari No Bonan)</p>
                <p className="mt-0.5 font-mono text-base font-extrabold text-[#0B5E3B]">
                  {selectedBonan ? selectedBonan.no_spk || 'Tanpa SPK' : '-'}
                </p>
              </div>
            </div>

            {selectedBonan && (
              <ClayCard variant="mint" padding="sm" className="grid gap-2 sm:grid-cols-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Total Material di-Bon</p>
                  <p className="text-base font-extrabold text-[#0B5E3B]">
                    {selectedBonan.items.length} jenis ({selectedBonan.items.reduce((s, it) => s + it.qty_out, 0)} unit)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Sisa Belum Kembali</p>
                  <p className="text-base font-extrabold text-[#2E7D32]">
                    {selectedBonan.items.reduce((s, it) => s + (it.qty_out - it.qty_returned), 0)} unit
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-[#4C6B5D]">Penerima Bonan</p>
                  <p className="font-extrabold text-[#0B5E3B]">{selectedBonan.receiver_name}</p>
                </div>
              </ClayCard>
            )}

            {selectedBonan && (
              <div className="space-y-3">
                {retLines.map((line, idx) => {
                  const selectedKey = line.materialId && line.rackId ? `${line.materialId}::${line.rackId}` : '';
                  const bonItem = selectedBonan.items.find(
                    (it) => it.material_id === line.materialId && it.rack_id === line.rackId
                  );
                  const maxRem = bonItem ? bonItem.qty_out - bonItem.qty_returned : 0;
                  const rk = racksById.get(line.rackId);
                  const sl = storlocsById.get(line.storlocId);

                  return (
                    <div key={line.id} className="min-w-0 space-y-3 rounded-3xl border border-[#A7D7C5]/80 bg-[#F5FBF8] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-[#0B5E3B] px-3 py-1 text-xs font-extrabold text-white">
                          Item Return #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <ClayButton
                            variant="mint"
                            onClick={() => setScanTarget({ mode: 'return', lineId: line.id })}
                            className="min-h-[42px] px-3 text-xs"
                          >
                            <QrCode className="h-4 w-4" />
                            Scan Label Material QR
                          </ClayButton>
                          {retLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRetLines((prev) => prev.filter((x) => x.id !== line.id))}
                              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FDECEC] text-[#C62828]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <ClaySearchSelect
                        label="Kode Barang (Dari No Bonan)"
                        value={selectedKey}
                        options={returnMaterialOptions}
                        onChange={(combo) => {
                          const [mId, rId] = combo.split('::');
                          const bi = selectedBonan.items.find((it) => it.material_id === mId && it.rack_id === rId);
                          if (bi) {
                            setRetLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      materialId: bi.material_id,
                                      rackId: bi.rack_id,
                                      storlocId: bi.storloc_id,
                                      plantCode: bi.plant_code,
                                      qty: '1',
                                    }
                                  : l
                              )
                            );
                          }
                        }}
                      />

                      <div className="grid gap-2 rounded-2xl bg-white p-3 text-xs sm:grid-cols-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-[#4C6B5D]">Rak Asal (Otomatis)</span>
                          <p className="font-extrabold text-[#0B5E3B]">{rk?.code ?? '-'}</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-[#4C6B5D]">StorLoc (Otomatis)</span>
                          <p className="font-extrabold text-[#0B5E3B]">{sl ? `${sl.code} - ${sl.name}` : '-'}</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-[#4C6B5D]">Plant (Otomatis)</span>
                          <p className="font-extrabold text-[#0B5E3B]">{line.plantCode || '-'}</p>
                        </div>
                      </div>

                      <ClayInput
                        label={`Jumlah Qty Dikembalikan (Maks. Sisa Bonan: ${maxRem})`}
                        type="number"
                        min={1}
                        max={Math.max(1, maxRem)}
                        value={line.qty}
                        onChange={(e) =>
                          setRetLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, qty: e.target.value } : l)))
                        }
                      />
                    </div>
                  );
                })}

                {selectedBonan.items.length > 1 && (
                  <ClayButton
                    variant="white"
                    fullWidth
                    onClick={() => setRetLines((prev) => [...prev, makeEmptyLine()])}
                  >
                    <Plus className="h-4 w-4" />
                    Tambahkan Material dari Bonan Ini
                  </ClayButton>
                )}
              </div>
            )}

            <ClayTextarea
              label="Alasan Pengembalian (Wajib)"
              placeholder="Contoh: Sisa pemakaian PM mesin Line 2..."
              value={retReason}
              onChange={(e) => setRetReason(e.target.value)}
            />
            {operatorReadonlyBanner('Nama Operator Penerima')}
            <ClayButton type="submit" variant="primary" fullWidth size="lg" disabled={submitting || !retNoBonan}>
              {submitting ? 'Menyimpan...' : 'Simpan Return Produksi'}
            </ClayButton>
          </form>
        </ClayCard>
      )}

      {/* 5. ADJUST (Khusus Admin & Pengawas) */}
      {tab === 'ADJUST' && permissions.canAdjust && (
        <ClayCard className="space-y-4">
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const lineErr = validateLines(adjLines, 'adjust');
              if (lineErr) {
                setFeedback({ ok: false, msg: lineErr });
                return;
              }
              if (!adjNotes.trim()) {
                setFeedback({ ok: false, msg: 'Catatan wajib diisi untuk transaksi ADJUST.' });
                return;
              }
              const ok = await confirmAction({
                title: 'Konfirmasi ADJUST Stok',
                message: `Apakah Anda yakin ingin menyesuaikan saldo stok untuk ${adjLines.length} baris material?`,
                confirmLabel: 'Ya, Simpan ADJUST',
                danger: true,
              });
              if (!ok) return;
              setSubmitting(true);
              const res = await submitBatchAdjust(
                adjLines.map((l) => ({
                  materialId: l.materialId,
                  rackId: l.rackId,
                  storlocId: l.storlocId,
                  plantCode: l.plantCode,
                  qty: Number(l.qty),
                })),
                adjNotes
              );
              setSubmitting(false);
              if (!res.ok) setFeedback({ ok: false, msg: res.error || 'Adjust gagal.' });
              else {
                setAdjLines([makeEmptyLine('')]);
                setAdjNotes('');
                setFeedback({ ok: true, msg: 'Penyesuaian stok (ADJUST) berhasil disimpan.' });
              }
            }}
          >
            {renderMultiItemRows('adjust', adjLines, setAdjLines)}
            <ClayTextarea
              label="Catatan (Wajib)"
              required
              placeholder="Catatan hasil opname / penyesuaian..."
              value={adjNotes}
              onChange={(e) => setAdjNotes(e.target.value)}
            />
            {operatorReadonlyBanner()}
            <ClayButton type="submit" variant="dark" fullWidth size="lg" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan ADJUST Stok'}
            </ClayButton>
          </form>
        </ClayCard>
      )}

      {/* 6. RIWAYAT */}
      {tab === 'HISTORY' && (
        <ClayCard className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                Audit Riwayat Transaksi ({sortedTransactions.length}
                {hasActiveHistoryFilters ? ` / ${transactions.length}` : ''})
              </h2>
              <p className="text-[11px] text-[#4C6B5D]">
                Saring riwayat berdasarkan kode barang, StorLoc, jenis transaksi, atau kata kunci.
              </p>
            </div>
            {hasActiveHistoryFilters && (
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start rounded-2xl border border-[#A7D7C5] bg-[#F5FBF8] px-3.5 py-2 text-xs font-extrabold text-[#0B5E3B] transition hover:bg-[#E8F6F0] active:scale-[0.98] sm:self-auto"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Filter
              </button>
            )}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-[#A7D7C5]/70 bg-[#F5FBF8] p-3">
            {/* Kolom Pencarian */}
            <div className="relative">
              <label htmlFor="history-search-input" className="mb-1 block text-[11px] font-bold text-[#0B5E3B]">
                Pencarian Riwayat
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#4C6B5D]"
                  aria-hidden="true"
                />
                <input
                  id="history-search-input"
                  type="search"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari kode/nama barang, rak, bonan, mesin, operator, catatan..."
                  className="clay-input min-h-[44px] w-full py-2 pl-10 pr-12 text-xs font-semibold text-[#0B5E3B] placeholder:text-[#4C6B5D]/80"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[#4C6B5D] transition hover:bg-[#E8F6F0] hover:text-[#0B5E3B]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Kode Barang, StorLoc, Jenis, Urutan */}
            <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0">
                <ClaySearchSelect
                  label="Kode Barang"
                  placeholder="Semua Kode Barang"
                  value={historyMaterialFilter}
                  options={historyMaterialOptions}
                  onChange={(v) => setHistoryMaterialFilter(v)}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="history-storloc-filter" className="mb-1 block text-xs font-bold text-[#0B5E3B]">
                  StorLoc
                </label>
                <select
                  id="history-storloc-filter"
                  aria-label="Filter StorLoc"
                  value={historyStorlocFilter}
                  onChange={(e) => setHistoryStorlocFilter(e.target.value)}
                  className="clay-input min-h-[44px] w-full px-3 py-2 text-xs font-bold text-[#0B5E3B]"
                >
                  <option value="ALL">Semua StorLoc</option>
                  {storlocs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="history-type-filter" className="mb-1 block text-xs font-bold text-[#0B5E3B]">
                  Jenis Transaksi
                </label>
                <select
                  id="history-type-filter"
                  aria-label="Filter jenis transaksi"
                  value={historyTypeFilter}
                  onChange={(e) => setHistoryTypeFilter(e.target.value)}
                  className="clay-input min-h-[44px] w-full px-3 py-2 text-xs font-bold text-[#0B5E3B]"
                >
                  <option value="ALL">Semua Jenis</option>
                  <option value="IN">IN (Goods Receipt)</option>
                  <option value="OUT">OUT (Bonan)</option>
                  <option value="MUTATION">MUTATION</option>
                  <option value="RETURN">RETURN</option>
                  <option value="ADJUST">ADJUST</option>
                  <option value="UNDO">UNDO</option>
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="history-sort-select" className="mb-1 block text-xs font-bold text-[#0B5E3B]">
                  Urutkan
                </label>
                <select
                  id="history-sort-select"
                  aria-label="Urutkan riwayat transaksi"
                  value={historySort}
                  onChange={(e) => setHistorySort(e.target.value as typeof historySort)}
                  className="clay-input min-h-[44px] w-full px-3 py-2 text-xs font-bold text-[#0B5E3B]"
                >
                  <option value="newest">Waktu Terbaru</option>
                  <option value="oldest">Waktu Terlama</option>
                  <option value="qty-desc">Qty Terbesar</option>
                  <option value="qty-asc">Qty Terkecil</option>
                  <option value="code-asc">Kode Barang (A-Z)</option>
                </select>
              </div>
            </div>
          </div>

          {sortedTransactions.length === 0 ? (
            <div className="space-y-2.5 rounded-2xl border border-dashed border-[#A7D7C5] bg-[#F5FBF8] p-6 text-center">
              <p className="text-xs font-extrabold text-[#0B5E3B]">
                {transactions.length === 0
                  ? 'Belum ada riwayat transaksi.'
                  : 'Tidak ada transaksi yang cocok dengan filter.'}
              </p>
              <p className="text-[11px] text-[#4C6B5D]">
                {transactions.length === 0
                  ? 'Catat Goods Receipt, Bonan, atau Mutasi untuk mulai melihat riwayat di sini.'
                  : 'Ubah kata kunci pencarian atau reset filter untuk menampilkan semua riwayat.'}
              </p>
              {hasActiveHistoryFilters && (
                <button
                  type="button"
                  onClick={resetHistoryFilters}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#0B5E3B] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#094A2E] active:scale-[0.98]"
                >
                  Reset Semua Filter
                </button>
              )}
            </div>
          ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {sortedTransactions.map((tx) => {
              const mat = materialsById.get(tx.material_id);
              const fromRack = tx.from_rack_id ? racksById.get(tx.from_rack_id) : undefined;
              const toRack = tx.to_rack_id ? racksById.get(tx.to_rack_id) : undefined;
              const fromStorloc = storlocsById.get(tx.from_storloc_id || fromRack?.storloc_id || '');
              const toStorloc = storlocsById.get(tx.to_storloc_id || toRack?.storloc_id || '');
              const storlocLabel =
                fromStorloc && toStorloc && fromStorloc.id !== toStorloc.id
                  ? `${fromStorloc.code} → ${toStorloc.code}`
                  : (toStorloc?.code || fromStorloc?.code || '-');
              const plantLabel = (tx.plant_code || mat?.plant_code || '-').trim() || '-';
              const canUndo = permissions.canUndo && tx.tx_type !== 'UNDO' && tx.is_undone !== 1;
              return (
                <div key={tx.id} className="rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#0B5E3B] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
                          {tx.tx_type}
                        </span>
                        <span className="font-mono font-extrabold text-[#2E7D32]">{mat?.code ?? tx.material_id}</span>
                      </div>
                      <p className="font-extrabold text-[#0B5E3B]">{mat?.name ?? '-'}</p>
                      <p className="font-mono text-[11px] font-semibold text-[#4C6B5D]">
                        Plant: <strong className="text-[#0B5E3B]">{plantLabel}</strong> • StorLoc:{' '}
                        <strong className="text-[#0B5E3B]">{storlocLabel}</strong>
                        {tx.no_bonan ? (
                          <>
                            {' '}• Bonan: <strong className="text-[#0B5E3B]">{tx.no_bonan}</strong>
                          </>
                        ) : null}
                      </p>
                      <p className="text-[#4C6B5D]">
                        {fromRack ? `Dari ${fromRack.code}` : ''} {toRack ? `→ Ke ${toRack.code}` : ''} • Qty:{' '}
                        <strong>{tx.qty}</strong> ({tx.stock_before} → {tx.stock_after})
                      </p>
                      {(tx.receiver_name || tx.pic_name) && (
                        <p className="text-[#4C6B5D]">
                          Penerima: <strong>{tx.receiver_name || '-'}</strong> • PJ: <strong>{tx.pic_name || '-'}</strong>
                        </p>
                      )}
                      {(tx.no_mesin || tx.department_name) && (
                        <p className="text-[#4C6B5D]">
                          {tx.no_mesin ? (
                            <>
                              Mesin: <strong>{tx.no_mesin}</strong>
                              {tx.department_name ? ' • ' : ''}
                            </>
                          ) : null}
                          {tx.department_name ? (
                            <>
                              Dept: <strong>{tx.department_name}</strong>
                            </>
                          ) : null}
                        </p>
                      )}
                      <p className="text-[#4C6B5D]">
                        Operator: <strong>{tx.operator_name}</strong> ({tx.operator_nik}) •{' '}
                        {new Date(tx.created_at).toLocaleString('id-ID')}
                      </p>
                      {tx.reason && <p className="italic text-[#4C6B5D]">"{tx.reason}"</p>}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1.5">
                      {permissions.canTransact && tx.tx_type === 'OUT' && tx.no_bonan && tx.is_undone !== 1 && (
                        <button
                          type="button"
                          onClick={() => startEditBonan(tx.no_bonan!)}
                          aria-label={`Edit Bonan ${tx.no_bonan}`}
                          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#0B5E3B]/30 bg-[#E8F6F0] px-3 py-2 text-xs font-extrabold text-[#0B5E3B] shadow-xs transition hover:bg-[#D4EFE4] active:scale-[0.98]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      )}
                      {canUndo && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: 'Konfirmasi Undo Transaksi',
                              message: `Apakah Anda yakin ingin membatalkan (Undo) transaksi ${tx.tx_type} sebanyak ${tx.qty}? Saldo stok akan dikembalikan otomatis.`,
                              confirmLabel: 'Ya, Undo',
                              danger: true,
                            });
                            if (!ok) return;
                            const r = await undoTransaction(tx.id);
                            setFeedback(
                              r.ok
                                ? { ok: true, msg: 'Transaksi berhasil dibatalkan (Undo).' }
                                : { ok: false, msg: r.error || 'Gagal Undo.' }
                            );
                          }}
                          className="min-h-[44px] min-w-[44px] shrink-0 cursor-pointer rounded-xl border border-[#A7D7C5] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0B5E3B] shadow-xs transition hover:bg-[#E8F6F0] active:scale-[0.98]"
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </ClayCard>
      )}

      {/* 6. STOCK OPNAME / CYCLE COUNT (Admin & Pengawas) */}
      {tab === 'OPNAME' && permissions.canAdjust && (() => {
        const rackStocks = opnameRackId ? stocks.filter((s) => s.rack_id === opnameRackId) : [];
        const changedLines = rackStocks
          .map((s) => {
            const raw = opnameCounts[s.id];
            if (raw === undefined || raw.trim() === '') return null;
            const physical = Math.max(0, Math.floor(Number(raw)));
            if (!Number.isFinite(physical) || physical === s.qty) return null;
            return { stock: s, physical, diff: physical - s.qty };
          })
          .filter((x): x is { stock: (typeof rackStocks)[number]; physical: number; diff: number } => Boolean(x));

        return (
          <ClayCard className="space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#0B5E3B]">
                  Stock Opname / Cycle Count per Rak
                </h2>
                <p className="text-[11px] text-[#4C6B5D]">
                  Pilih rak, masukkan hasil hitung fisik, lalu terapkan penyesuaian massal (1 klik).
                </p>
              </div>
              {changedLines.length > 0 && (
                <span className="rounded-full bg-[#FFF5D9] px-3 py-1 text-xs font-extrabold text-[#7A4B00]">
                  {changedLines.length} item berselisih
                </span>
              )}
            </div>

            <ClaySearchSelect
              label="Pilih Rak untuk Stock Opname"
              placeholder="Cari kode rak (misal A1, B2)..."
              value={opnameRackId}
              options={rackOptions}
              onChange={(val) => {
                setOpnameRackId(val);
                const nextCounts: Record<string, string> = {};
                stocks
                  .filter((s) => s.rack_id === val)
                  .forEach((s) => {
                    nextCounts[s.id] = String(s.qty);
                  });
                setOpnameCounts(nextCounts);
              }}
            />

            {opnameRackId && rackStocks.length === 0 && (
              <p className="rounded-2xl bg-[#F5FBF8] p-4 text-center text-xs font-semibold text-[#4C6B5D]">
                Belum ada catatan stok sistem pada rak ini. Gunakan tab Goods Receipt untuk menambahkan stok baru.
              </p>
            )}

            {rackStocks.length > 0 && (
              <div className="space-y-2.5">
                {rackStocks.map((s) => {
                  const mat = materialsById.get(s.material_id);
                  const sl = storlocsById.get(s.storloc_id);
                  const valStr = opnameCounts[s.id] ?? String(s.qty);
                  const physical = valStr.trim() === '' ? s.qty : Math.max(0, Math.floor(Number(valStr) || 0));
                  const diff = physical - s.qty;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between gap-2 rounded-2xl border border-[#A7D7C5]/60 bg-[#F5FBF8] p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-[#0B5E3B]">
                            {mat?.code ?? s.material_id}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black text-white"
                            style={{ backgroundColor: sl?.color || '#2E7D32' }}
                          >
                            {sl?.code ?? '-'}
                          </span>
                          <span className="rounded bg-[#0B5E3B] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {s.plant_code}
                          </span>
                        </div>
                        <p className="truncate text-xs font-bold text-[#0B5E3B]">{mat?.name ?? '-'}</p>
                        <p className="text-[11px] text-[#4C6B5D]">
                          Stok Sistem: <strong>{s.qty}</strong> {mat?.unit ?? ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-28">
                          <ClayInput
                            label="Qty Fisik"
                            type="number"
                            min={0}
                            value={valStr}
                            onChange={(e) => setOpnameCounts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          />
                        </div>
                        <span
                          className={`mt-5 rounded-xl px-2.5 py-1.5 font-mono text-xs font-extrabold ${
                            diff === 0
                              ? 'bg-[#E8F6F0] text-[#0B5E3B]'
                              : diff > 0
                                ? 'bg-[#E3F2FD] text-[#0D47A1]'
                                : 'bg-[#FDECEC] text-[#C62828]'
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <ClayTextarea
                  label="Catatan Stock Opname (Opsional)"
                  placeholder="Misal: Cycle count mingguan rak A1..."
                  value={opnameNotes}
                  onChange={(e) => setOpnameNotes(e.target.value)}
                />

                {operatorReadonlyBanner('Supervisor Stock Opname')}

                <ClayButton
                  variant="primary"
                  fullWidth
                  size="lg"
                  disabled={submitting || changedLines.length === 0}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: 'Konfirmasi Simpan Stock Opname',
                      message: `Terapkan hasil Stock Opname dan sesuaikan saldo untuk ${changedLines.length} material yang berubah?`,
                      confirmLabel: 'Ya, Simpan Opname',
                      danger: true,
                    });
                    if (!ok) return;
                    setSubmitting(true);
                    const res = await submitBatchAdjust(
                      changedLines.map(({ stock, physical }) => ({
                        materialId: stock.material_id,
                        rackId: stock.rack_id,
                        storlocId: stock.storloc_id,
                        plantCode: stock.plant_code,
                        qty: physical,
                      })),
                      opnameNotes.trim() || `Stock Opname Rak ${racksById.get(opnameRackId)?.code ?? opnameRackId}`
                    );
                    setSubmitting(false);
                    if (!res.ok) {
                      setFeedback({ ok: false, msg: res.error || 'Stock Opname gagal disimpan.' });
                    } else {
                      setOpnameNotes('');
                      setFeedback({
                        ok: true,
                        msg: `Stock Opname selesai: ${changedLines.length} item disesuaikan ke stok fisik.`,
                      });
                    }
                  }}
                >
                  {submitting
                    ? 'Menyimpan Opname...'
                    : changedLines.length > 0
                      ? `Terapkan Penyesuaian Opname (${changedLines.length} Item)`
                      : 'Semua Qty Fisik Sama dengan Sistem'}
                </ClayButton>
              </div>
            )}
          </ClayCard>
        );
      })()}

      <ScannerModal
        open={Boolean(scanTarget)}
        pickMode={scanTarget?.mode === 'mut_to_rack' ? 'rack' : 'label'}
        title={scanTarget?.mode === 'mut_to_rack' ? 'Scan QR Rak Tujuan' : 'Scan Label Material QR'}
        onClose={() => setScanTarget(null)}
        onOpenMaterial={() => {}}
        onOpenRack={() => {}}
        onPickResult={handleScanPicked}
      />
    </div>
  );
};
