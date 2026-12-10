import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ClayConfirmModal } from '../components/clay/ClayConfirmModal';
import { DEMO_SNAPSHOT } from '../data/demoSeed';
import { offlineDb, type RecentSearchItem, type SyncQueueItem } from './offlineDb';
import {
  DEFAULT_GUEST_PAGES,
  DEFAULT_STAFF_PAGES,
  normalizePagePermissions,
  RACK_LEVELS,
  type AppUser,
  type AuditLog,
  type BonanHeader,
  type Category,
  type CreateLabelBatchInput,
  type Department,
  type HandoverStatus,
  type Material,
  type MaterialLabel,
  type PagePermissions,
  type Plant,
  type Rack,
  type SnapshotPayload,
  type StaffRole,
  type StockHealthStatus,
  type StockRecord,
  type StockTransaction,
  type StorLoc,
  type TxBatchLineInput,
  type UserRole,
} from '../types/invora';

export interface GooeyToastItem {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  prominent?: boolean;
  durationMs?: number;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export type ScanResult =
  | { kind: 'rack'; rack: Rack; items: { material: Material; stock: StockRecord; storloc?: StorLoc }[] }
  | { kind: 'label'; label: MaterialLabel }
  | { kind: 'material'; material: Material }
  | { kind: 'not_found'; raw: string };

export interface MaterialAlert {
  material: Material;
  totalQty: number;
  status: Exclude<StockHealthStatus, 'aman'>;
}

export interface Permissions {
  canViewStock: boolean;
  canTransact: boolean;
  canMutate: boolean;
  canCreateMasterOrLabel: boolean;
  canAdjust: boolean;
  canUndo: boolean;
  canDelete: boolean;
  canAccessDatabase: boolean;
  canEditDatabase: boolean;
  canAccessUserDatabase: boolean;
  canViewFullHistory: boolean;
}

interface InvoraContextValue {
  isReady: boolean;
  role: UserRole | null;
  currentUser: AppUser | null;
  authToken: string | null;
  permissions: Permissions;
  pageAccess: PagePermissions;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toasts: GooeyToastItem[];
  notify: (input: Omit<GooeyToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string) => void;
  confirmAction: (options: ConfirmDialogOptions) => Promise<boolean>;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  pendingSyncItems: SyncQueueItem[];
  backendMode: 'cloudflare-d1' | 'offline-local';
  lastSyncAt: string | null;

  users: AppUser[];
  plants: Plant[];
  storlocs: StorLoc[];
  categories: Category[];
  departments: Department[];
  racks: Rack[];
  materials: Material[];
  stocks: StockRecord[];
  bonans: BonanHeader[];
  transactions: StockTransaction[];
  labels: MaterialLabel[];
  auditLogs: AuditLog[];
  recentSearches: RecentSearchItem[];
  favoriteIds: string[];
  lowStockAlerts: MaterialAlert[];
  overstockAlerts: MaterialAlert[];

  getMaterialTotalStock: (materialId: string) => number;
  getMaterialStockHealth: (materialId: string) => StockHealthStatus;
  getMaterialStockRows: (materialId: string) => { stock: StockRecord; rack?: Rack; storloc?: StorLoc }[];
  getMaterialJalurStocks: (materialId: string) => {
    key: string;
    storlocId: string;
    storloc?: StorLoc;
    plantCode: string;
    plant?: Plant;
    totalQty: number;
    racks: { rack?: Rack; qty: number }[];
  }[];
  getRackContents: (rackId: string) => { material: Material; stock: StockRecord; storloc?: StorLoc }[];

  enterGuestMode: () => Promise<void>;
  loginByNik: (nik: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logoutToAuthScreen: (options?: { skipConfirm?: boolean }) => Promise<void>;
  changeMyPassword: (oldPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateMyEmail: (email: string) => Promise<{ ok: boolean; email?: string | null; error?: string }>;

  syncNow: () => Promise<void>;
  syncQueueItemById: (id: number) => Promise<{ ok: boolean; error?: string }>;
  syncAllQueue: () => Promise<{ synced: number; failed: number }>;
  deleteQueueItem: (id: number) => Promise<void>;
  getNextBonanNumber: () => Promise<string>;
  submitBatchIn: (items: TxBatchLineInput[], notes: string) => Promise<{ ok: boolean; error?: string }>;
  submitBonan: (input: {
    noMesin: string;
    noSpk: string;
    departmentId?: string;
    departmentName?: string;
    receiverName: string;
    picName: string;
    reason: string;
    items: TxBatchLineInput[];
  }) => Promise<{ ok: boolean; error?: string; noBonan?: string }>;
  updateBonan: (
    noBonan: string,
    input: {
      noMesin: string;
      noSpk: string;
      departmentId?: string;
      departmentName?: string;
      receiverName: string;
      picName: string;
      reason: string;
      items: (TxBatchLineInput & { bonanItemId?: string })[];
    }
  ) => Promise<{ ok: boolean; error?: string; noBonan?: string }>;
  submitMutation: (input: {
    materialId: string;
    fromRackId: string;
    fromStorlocId: string;
    toRackId: string;
    toStorlocId: string;
    plantCode: string;
    qty: number;
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  submitReturn: (input: { noBonan: string; reason: string; items: TxBatchLineInput[] }) => Promise<{ ok: boolean; error?: string }>;
  submitBatchAdjust: (items: TxBatchLineInput[], notes: string) => Promise<{ ok: boolean; error?: string }>;
  editStockCard: (
    stockId: string,
    input: { rackId: string; storlocId: string; plantCode: string; qty: number; reason: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteStockCard: (stockId: string) => Promise<{ ok: boolean; error?: string }>;
  undoTransaction: (txId: string) => Promise<{ ok: boolean; error?: string }>;
  saveHandoverStatuses: (
    updates: { id: string; status: HandoverStatus; handoverDate?: string | null }[],
    handoverDate?: string | null
  ) => Promise<{ ok: boolean; updated?: number; error?: string }>;

  createLabelsBatch: (input: CreateLabelBatchInput) => Promise<{ ok: boolean; error?: string; labels?: MaterialLabel[] }>;
  deleteLabel: (id: string) => Promise<{ ok: boolean; error?: string }>;
  bulkDeleteLabels: (ids: string[]) => Promise<{ ok: boolean; deletedCount?: number; error?: string }>;

  // Database CRUD + Import
  addMaterial: (
    input: Omit<Material, 'id' | 'is_active' | 'plant_code' | 'default_storloc_id'> & {
      plant_code?: string;
      default_storloc_id?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateMaterial: (
    id: string,
    input: Omit<Material, 'id' | 'is_active' | 'plant_code' | 'default_storloc_id'> & {
      plant_code?: string;
      default_storloc_id?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  importMaterials: (rows: Partial<Material>[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteMaterial: (id: string) => Promise<{ ok: boolean; error?: string }>;

  addRack: (input: { rack_name: string; level: string; storloc_id?: string }) => Promise<{ ok: boolean; error?: string }>;
  updateRack: (id: string, input: { rack_name: string; level: string; storloc_id?: string }) => Promise<{ ok: boolean; error?: string }>;
  importRacks: (rows: { rack_name?: string; level?: string; storloc_id?: string }[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteRack: (id: string) => Promise<{ ok: boolean; error?: string }>;

  addPlant: (input: Plant) => Promise<{ ok: boolean; error?: string }>;
  updatePlant: (code: string, input: { code?: string; name: string; color: string }) => Promise<{ ok: boolean; error?: string }>;
  importPlants: (rows: Partial<Plant>[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deletePlant: (code: string) => Promise<{ ok: boolean; error?: string }>;

  addStorloc: (input: Omit<StorLoc, 'id'>) => Promise<{ ok: boolean; error?: string }>;
  updateStorloc: (id: string, input: Omit<StorLoc, 'id'>) => Promise<{ ok: boolean; error?: string }>;
  importStorlocs: (rows: Partial<StorLoc>[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteStorloc: (id: string) => Promise<{ ok: boolean; error?: string }>;

  addCategory: (name: string, color?: string) => Promise<{ ok: boolean; error?: string }>;
  updateCategory: (id: string, name: string, color?: string) => Promise<{ ok: boolean; error?: string }>;
  importCategories: (rows: { name?: string; color?: string }[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string }>;

  addDepartment: (name: string) => Promise<{ ok: boolean; error?: string }>;
  updateDepartment: (id: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  importDepartments: (rows: { name?: string }[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteDepartment: (id: string) => Promise<{ ok: boolean; error?: string }>;

  addUser: (input: { nik: string; name: string; role: StaffRole; email?: string; password: string; page_permissions?: PagePermissions }) => Promise<{ ok: boolean; error?: string }>;
  updateUser: (nik: string, input: { name: string; role: StaffRole; email?: string; password?: string; page_permissions?: PagePermissions }) => Promise<{ ok: boolean; error?: string }>;
  importUsers: (rows: { nik?: string; name?: string; role?: string; password?: string }[]) => Promise<{ ok: boolean; inserted?: number; skipped?: number; error?: string }>;
  deleteUser: (nik: string) => Promise<{ ok: boolean; error?: string }>;
  bulkDeleteDatabase: (
    entity: 'materials' | 'racks' | 'plants' | 'storlocs' | 'categories' | 'departments' | 'users',
    ids: string[]
  ) => Promise<{ ok: boolean; deletedCount?: number; error?: string }>;

  recordRecentSearch: (query: string, materialId?: string) => Promise<void>;
  toggleFavorite: (materialId: string) => Promise<void>;
  parseScanPayload: (rawText: string) => Promise<ScanResult>;
  exportBackupJson: () => string;
}

const InvoraContext = createContext<InvoraContextValue | null>(null);

async function sha256Client(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const DEMO_OFFLINE_PASSWORDS: Record<string, string> = {
  '100001': '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '200001': 'dc877932c1eab1090656cc35e8402c1abec8e7b09e1d36aae23c23b9fb742e75',
  '300001': 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d',
  '300002': 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d',
};

function getWibPrefix(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(wib.getUTCFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

export const InvoraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [pendingSyncItems, setPendingSyncItems] = useState<SyncQueueItem[]>([]);
  const [backendMode, setBackendMode] = useState<'cloudflare-d1' | 'offline-local'>('offline-local');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const [users, setUsers] = useState<AppUser[]>([]);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [storlocs, setStorlocs] = useState<StorLoc[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [racks, setRacks] = useState<Rack[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [stocks, setStocks] = useState<StockRecord[]>([]);
  const [bonans, setBonans] = useState<BonanHeader[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [labels, setLabels] = useState<MaterialLabel[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<GooeyToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogOptions | null>(null);
  const confirmResolverRef = useRef<((accepted: boolean) => void) | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const lastSyncAttemptMsRef = useRef<number>(0);
  const snapshotEtagRef = useRef<string | null>(null);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  const confirmAction = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
    }
    setConfirmState(options);
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  const handleResolveConfirm = useCallback((accepted: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    if (resolver) resolver(accepted);
  }, []);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('invora_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('invora_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toastTimersRef = useRef<Map<string, { timerId: number; remaining: number; startedAt: number }>>(new Map());

  const clearToastTimer = useCallback((id: string) => {
    const entry = toastTimersRef.current.get(id);
    if (entry) {
      window.clearTimeout(entry.timerId);
      toastTimersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearToastTimer(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [clearToastTimer]
  );

  const scheduleToastDismiss = useCallback(
    (id: string, durationMs: number) => {
      clearToastTimer(id);
      if (durationMs <= 0) return;
      const startedAt = Date.now();
      const timerId = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, { timerId, remaining: durationMs, startedAt });
    },
    [clearToastTimer]
  );

  const pauseToast = useCallback((id: string) => {
    const entry = toastTimersRef.current.get(id);
    if (!entry) return;
    window.clearTimeout(entry.timerId);
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(400, entry.remaining - elapsed);
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      const entry = toastTimersRef.current.get(id);
      if (!entry) return;
      scheduleToastDismiss(id, entry.remaining);
    },
    [scheduleToastDismiss]
  );

  const notify = useCallback(
    (input: Omit<GooeyToastItem, 'id'>) => {
      const prominent = input.prominent ?? input.type === 'error';
      const defaultDuration = prominent ? (input.type === 'error' ? 0 : 4500) : 2400;
      const durationMs = input.durationMs ?? defaultDuration;
      const id = crypto.randomUUID();
      const nextItem: GooeyToastItem = { ...input, id, prominent, durationMs };

      setToasts((prev) => {
        // Anti-duplikat: hapus item yang sama agar tidak menumpuk
        const deduped = prev.filter(
          (t) => !(t.type === input.type && t.title === input.title && (t.message ?? '') === (input.message ?? ''))
        );
        if (prominent) {
          // Maksimal 1 notifikasi tengah aktif sekaligus; ganti yang lama
          const withoutOldProminent = deduped.filter((t) => !t.prominent);
          return [nextItem, ...withoutOldProminent].slice(0, 3);
        }
        const prominentItems = deduped.filter((t) => t.prominent);
        const miniItems = deduped.filter((t) => !t.prominent).slice(0, 1);
        return [...prominentItems, nextItem, ...miniItems];
      });

      scheduleToastDismiss(id, durationMs);
    },
    [scheduleToastDismiss]
  );

  const pageAccess = useMemo<PagePermissions>(() => {
    if (role === 'guest' || !role) return { ...DEFAULT_GUEST_PAGES };
    return normalizePagePermissions(currentUser?.page_permissions, DEFAULT_STAFF_PAGES);
  }, [currentUser?.page_permissions, role]);

  const permissions = useMemo<Permissions>(() => {
    const isStaff = role === 'operator' || role === 'admin' || role === 'pengawas';
    const isSup = role === 'admin' || role === 'pengawas';
    return {
      canViewStock: role !== null,
      canTransact: isStaff && pageAccess.transactions === 'full',
      canMutate: isStaff && pageAccess.transactions === 'full',
      canCreateMasterOrLabel: isStaff && pageAccess.labels === 'full',
      canAdjust: isSup && pageAccess.transactions === 'full',
      canUndo: isSup && pageAccess.transactions === 'full',
      canDelete: isSup && pageAccess.database === 'full',
      canAccessDatabase: isStaff && pageAccess.database !== 'none',
      canEditDatabase: isStaff && pageAccess.database === 'full',
      canAccessUserDatabase: isSup && pageAccess.database !== 'none',
      canViewFullHistory: isStaff,
    };
  }, [pageAccess.database, pageAccess.labels, pageAccess.transactions, role]);

  const loadFromIndexedDb = useCallback(async () => {
    const [
      usr,
      pl,
      sl,
      cat,
      dep,
      rk,
      mat,
      stk,
      bns,
      tx,
      lbl,
      aud,
      recent,
      fav,
      queueCount,
      kvRole,
      kvToken,
      kvUser,
      kvSync,
    ] = await Promise.all([
      offlineDb.users.toArray(),
      offlineDb.plants.toArray(),
      offlineDb.storlocs.toArray(),
      offlineDb.categories.toArray(),
      offlineDb.departments.toArray(),
      offlineDb.racks.toArray(),
      offlineDb.materials.toArray(),
      offlineDb.stocks.toArray(),
      offlineDb.bonans.orderBy('created_at').reverse().toArray(),
      offlineDb.transactions.orderBy('created_at').reverse().toArray(),
      offlineDb.labels.orderBy('printed_at').reverse().toArray(),
      offlineDb.auditLogs.orderBy('created_at').reverse().toArray(),
      offlineDb.recentSearches.orderBy('searchedAt').reverse().limit(8).toArray(),
      offlineDb.favorites.toArray(),
      offlineDb.syncQueue.orderBy('createdAt').toArray(),
      offlineDb.kv.get('auth_role'),
      offlineDb.kv.get('auth_token'),
      offlineDb.kv.get('auth_user'),
      offlineDb.kv.get('last_sync_at'),
    ]);

    const naturalCollator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    setUsers(usr.filter((u) => u.is_active !== 0).sort((a, b) => naturalCollator.compare(a.nik, b.nik)));
    setPlants([...pl].sort((a, b) => naturalCollator.compare(a.code, b.code)));
    setStorlocs([...sl].sort((a, b) => naturalCollator.compare(a.code, b.code)));
    setCategories([...cat].sort((a, b) => naturalCollator.compare(a.name, b.name)));
    setDepartments([...dep].sort((a, b) => naturalCollator.compare(a.name, b.name)));
    setRacks(rk.filter((r) => r.is_active !== 0).sort((a, b) => naturalCollator.compare(a.code, b.code)));
    setMaterials(mat.filter((m) => m.is_active !== 0).sort((a, b) => naturalCollator.compare(a.code, b.code)));
    setStocks(stk);
    setBonans([...bns].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)));
    setTransactions([...tx].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)));
    setLabels(lbl);
    setAuditLogs(aud);
    setRecentSearches(recent);
    setFavoriteIds(fav.map((f) => f.materialId));
    const queueItems = Array.isArray(queueCount) ? queueCount : [];
    setPendingSyncItems(queueItems);
    setPendingSyncCount(queueItems.length);

    if (kvRole?.value === 'guest') {
      setRole('guest');
      setCurrentUser(null);
    } else if (kvRole?.value && ['operator', 'admin', 'pengawas'].includes(kvRole.value) && kvUser?.value) {
      try {
        const parsed = JSON.parse(kvUser.value) as AppUser;
        setRole(kvRole.value as UserRole);
        setCurrentUser(parsed);
      } catch {
        setRole(null);
      }
    }
    if (kvToken?.value) setAuthToken(kvToken.value);
    if (kvSync?.value) setLastSyncAt(kvSync.value);
  }, []);

  const persistSnapshotToIndexedDb = useCallback(async (snap: SnapshotPayload) => {
    await offlineDb.transaction(
      'rw',
      [
        offlineDb.users,
        offlineDb.plants,
        offlineDb.storlocs,
        offlineDb.categories,
        offlineDb.departments,
        offlineDb.racks,
        offlineDb.materials,
        offlineDb.stocks,
        offlineDb.bonans,
        offlineDb.transactions,
        offlineDb.labels,
        offlineDb.auditLogs,
        offlineDb.kv,
      ],
      async () => {
        await Promise.all([
          offlineDb.users.clear(),
          offlineDb.plants.clear(),
          offlineDb.storlocs.clear(),
          offlineDb.categories.clear(),
          offlineDb.departments.clear(),
          offlineDb.racks.clear(),
          offlineDb.materials.clear(),
          offlineDb.stocks.clear(),
          offlineDb.bonans.clear(),
          offlineDb.transactions.clear(),
          offlineDb.labels.clear(),
          offlineDb.auditLogs.clear(),
        ]);
        await Promise.all([
          offlineDb.users.bulkPut(snap.users),
          offlineDb.plants.bulkPut(snap.plants),
          offlineDb.storlocs.bulkPut(snap.storlocs),
          offlineDb.categories.bulkPut(snap.categories),
          offlineDb.departments.bulkPut(snap.departments ?? []),
          offlineDb.racks.bulkPut(snap.racks),
          offlineDb.materials.bulkPut(snap.materials),
          offlineDb.stocks.bulkPut(snap.stocks),
          offlineDb.bonans.bulkPut(snap.bonans),
          offlineDb.transactions.bulkPut(snap.transactions),
          offlineDb.labels.bulkPut(snap.labels),
          offlineDb.auditLogs.bulkPut(snap.auditLogs),
          offlineDb.kv.put({ key: 'last_sync_at', value: snap.serverTime ?? new Date().toISOString() }),
        ]);
      }
    );
  }, []);

  const FOCUS_SYNC_COOLDOWN_MS = 30_000;

  const refreshPendingQueue = useCallback(async () => {
    const items = await offlineDb.syncQueue.orderBy('createdAt').toArray();
    setPendingSyncItems(items);
    setPendingSyncCount(items.length);
    return items;
  }, []);

  const sendQueueItem = useCallback(
    async (qItem: SyncQueueItem, tok: string | null): Promise<{ ok: boolean; error?: string; networkError?: boolean }> => {
      if (tok?.startsWith('offline-demo-')) {
        return { ok: false, error: 'Mode demo offline tidak dapat sinkron ke server D1.' };
      }
      const qHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (tok && tok !== 'cookie-session') {
        qHeaders.Authorization = `Bearer ${tok}`;
      }
      const nowIso = new Date().toISOString();
      let requestBody = qItem.payloadJson;
      try {
        const parsed = JSON.parse(qItem.payloadJson) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !parsed.clientCreatedAt) {
          requestBody = JSON.stringify({ ...parsed, clientCreatedAt: qItem.createdAt });
        }
      } catch {
        // Gunakan payloadJson apa adanya
      }
      try {
        const qRes = await fetch(qItem.endpoint, {
          method: qItem.method,
          credentials: 'same-origin',
          headers: qHeaders,
          body: requestBody,
        });
        if (qRes.ok) {
          if (qItem.id !== undefined) await offlineDb.syncQueue.delete(qItem.id);
          return { ok: true };
        }
        const errBody = (await qRes.json().catch(() => ({}))) as { error?: string };
        const errMsg =
          errBody.error ||
          (qRes.status === 401
            ? 'Sesi login berakhir (401). Silakan login ulang lalu sinkronkan kembali.'
            : `Gagal sinkronisasi (HTTP ${qRes.status}).`);
        if (qItem.id !== undefined) {
          await offlineDb.syncQueue.update(qItem.id, {
            lastError: errMsg,
            lastAttemptAt: nowIso,
            retryCount: (qItem.retryCount ?? 0) + 1,
          });
        }
        return { ok: false, error: errMsg };
      } catch {
        const errMsg = 'Koneksi jaringan terputus atau timeout saat menghubungi server D1.';
        if (qItem.id !== undefined) {
          await offlineDb.syncQueue.update(qItem.id, {
            lastError: errMsg,
            lastAttemptAt: nowIso,
            retryCount: (qItem.retryCount ?? 0) + 1,
          });
        }
        return { ok: false, error: errMsg, networkError: true };
      }
    },
    []
  );

  const syncNow = useCallback(
    async (tokenOverride?: string | null, options?: { respectCooldown?: boolean; bypassEtag?: boolean }) => {
      if (!navigator.onLine) {
        setBackendMode('offline-local');
        return;
      }
      if (options?.respectCooldown && Date.now() - lastSyncAttemptMsRef.current < FOCUS_SYNC_COOLDOWN_MS) {
        return;
      }
      if (syncInFlightRef.current) {
        return syncInFlightRef.current;
      }

      const task = (async () => {
        lastSyncAttemptMsRef.current = Date.now();
        setIsSyncing(true);
        try {
          const tok = tokenOverride !== undefined ? tokenOverride : authTokenRef.current;
          const headers: Record<string, string> = {};
          if (tok && tok !== 'cookie-session' && !tok.startsWith('offline-demo-')) {
            headers.Authorization = `Bearer ${tok}`;
          }

          // Putar ulang antrean mutasi offline (syncQueue) jika ada — mendukung cookie HttpOnly maupun Bearer token
          const queued = await offlineDb.syncQueue.orderBy('createdAt').toArray();
          if (queued.length > 0 && !tok?.startsWith('offline-demo-')) {
            let syncedCount = 0;
            for (const qItem of queued) {
              const resItem = await sendQueueItem(qItem, tok);
              if (resItem.ok) {
                syncedCount += 1;
              } else if (resItem.networkError) {
                break;
              }
            }
            await refreshPendingQueue();
            if (syncedCount > 0) {
              snapshotEtagRef.current = null;
              notify({
                type: 'success',
                title: 'Antrean Offline Tersinkron',
                message: `${syncedCount} transaksi offline berhasil dikirim ke server D1.`,
              });
            }
          }

          if (!options?.bypassEtag && snapshotEtagRef.current) {
            headers['If-None-Match'] = snapshotEtagRef.current;
          }

          const res = await fetch('/api/snapshot', { headers, credentials: 'same-origin' });
          if (res.status === 304) {
            const newEtag = res.headers.get('ETag');
            if (newEtag) snapshotEtagRef.current = newEtag;
            setBackendMode('cloudflare-d1');
            setLastSyncAt(new Date().toISOString());
            return;
          }
          if (!res.ok) throw new Error('Snapshot gagal');
          const newEtag = res.headers.get('ETag');
          if (newEtag) snapshotEtagRef.current = newEtag;
          const snap = (await res.json()) as SnapshotPayload;
          await persistSnapshotToIndexedDb(snap);
          await loadFromIndexedDb();
          setBackendMode('cloudflare-d1');
          setLastSyncAt(snap.serverTime ?? new Date().toISOString());
        } catch {
          setBackendMode('offline-local');
        } finally {
          setIsSyncing(false);
          syncInFlightRef.current = null;
        }
      })();

      syncInFlightRef.current = task;
      return task;
    },
    [loadFromIndexedDb, notify, persistSnapshotToIndexedDb, refreshPendingQueue, sendQueueItem]
  );

  const syncQueueItemById = useCallback(
    async (id: number): Promise<{ ok: boolean; error?: string }> => {
      if (!navigator.onLine) {
        return { ok: false, error: 'Perangkat masih offline. Pastikan koneksi internet aktif.' };
      }
      const qItem = await offlineDb.syncQueue.get(id);
      if (!qItem) {
        await refreshPendingQueue();
        return { ok: false, error: 'Item antrean tidak ditemukan.' };
      }
      setIsSyncing(true);
      try {
        const res = await sendQueueItem(qItem, authTokenRef.current);
        await refreshPendingQueue();
        if (res.ok) {
          snapshotEtagRef.current = null;
          notify({
            type: 'success',
            title: 'Berhasil Update ke D1',
            message: `${qItem.kind} berhasil disinkronkan ke database D1.`,
          });
          setIsSyncing(false);
          await syncNow(undefined, { bypassEtag: true });
          return { ok: true };
        }
        notify({
          type: 'error',
          title: 'Sinkronisasi Gagal',
          message: res.error || 'Gagal mengirim transaksi ke database D1.',
        });
        return { ok: false, error: res.error };
      } finally {
        setIsSyncing(false);
      }
    },
    [notify, refreshPendingQueue, sendQueueItem, syncNow]
  );

  const syncAllQueue = useCallback(async (): Promise<{ synced: number; failed: number }> => {
    if (!navigator.onLine) {
      notify({
        type: 'warning',
        title: 'Perangkat Offline',
        message: 'Tidak dapat sinkronisasi manual saat perangkat offline.',
      });
      return { synced: 0, failed: pendingSyncItems.length };
    }
    const queued = await offlineDb.syncQueue.orderBy('createdAt').toArray();
    if (queued.length === 0) return { synced: 0, failed: 0 };
    setIsSyncing(true);
    let synced = 0;
    let failed = 0;
    try {
      for (const qItem of queued) {
        const res = await sendQueueItem(qItem, authTokenRef.current);
        if (res.ok) synced += 1;
        else {
          failed += 1;
          if (res.networkError) break;
        }
      }
      await refreshPendingQueue();
      if (synced > 0) {
        snapshotEtagRef.current = null;
        notify({
          type: 'success',
          title: 'Sinkronisasi Manual Selesai',
          message:
            failed > 0
              ? `${synced} transaksi berhasil ke D1, ${failed} transaksi masih gagal.`
              : `${synced} transaksi lokal berhasil diupdate ke database D1.`,
        });
        setIsSyncing(false);
        await syncNow(undefined, { bypassEtag: true });
      } else if (failed > 0) {
        notify({
          type: 'error',
          title: 'Sinkronisasi Gagal',
          message: `${failed} transaksi gagal dikirim ke D1. Periksa pesan error pada daftar antrean.`,
        });
      }
      return { synced, failed };
    } finally {
      setIsSyncing(false);
    }
  }, [notify, pendingSyncItems.length, refreshPendingQueue, sendQueueItem, syncNow]);

  const deleteQueueItem = useCallback(
    async (id: number) => {
      await offlineDb.syncQueue.delete(id);
      await refreshPendingQueue();
      notify({
        type: 'info',
        title: 'Antrean Lokal Dihapus',
        message: 'Item transaksi lokal telah dihapus dari antrean.',
      });
    },
    [notify, refreshPendingQueue]
  );

  // Auto-retry berkala jika masih ada antrean offline saat sinyal pulih (termasuk kondisi sinyal lemah tanpa event online)
  useEffect(() => {
    if (pendingSyncCount === 0) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine && !syncInFlightRef.current) {
        void syncNow(undefined, { bypassEtag: true });
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [pendingSyncCount, syncNow]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const count = await offlineDb.materials.count();
      if (count === 0) {
        await persistSnapshotToIndexedDb(DEMO_SNAPSHOT);
      }
      await loadFromIndexedDb();
      if (!active) return;
      setIsReady(true);
      await syncNow();
    };
    bootstrap();

    const onOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = () => {
      setIsOnline(false);
      setBackendMode('offline-local');
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow(undefined, { respectCooldown: true });
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loadFromIndexedDb, persistSnapshotToIndexedDb, syncNow]);

  const enterGuestMode = useCallback(async () => {
    snapshotEtagRef.current = null;
    authTokenRef.current = null;
    setRole('guest');
    setCurrentUser(null);
    setAuthToken(null);
    await offlineDb.kv.put({ key: 'auth_role', value: 'guest' });
    await offlineDb.kv.delete('auth_token');
    await offlineDb.kv.delete('auth_user');
  }, []);

  const loginByNik = useCallback(
    async (nik: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanNik = nik.trim();
      if (!cleanNik || !password) {
        return { ok: false, error: 'NIK dan kata sandi wajib diisi.' };
      }

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik: cleanNik, password }),
        });
        const data = (await res.json()) as { ok?: boolean; token?: string; user?: AppUser; error?: string };
        if (res.ok && data.user) {
          const nextToken = data.token ?? 'cookie-session';
          snapshotEtagRef.current = null;
          authTokenRef.current = nextToken;
          setRole(data.user.role);
          setCurrentUser(data.user);
          setAuthToken(nextToken);
          await offlineDb.kv.put({ key: 'auth_role', value: data.user.role });
          // Sesi online dikelola via cookie HttpOnly; hapus auth_token mentah dari IndexedDB
          await offlineDb.kv.delete('auth_token');
          await offlineDb.kv.put({ key: 'auth_user', value: JSON.stringify(data.user) });
          await syncNow(nextToken, { bypassEtag: true });
          return { ok: true };
        }
        if (res.status === 401 || res.status === 400 || res.status === 429) {
          return { ok: false, error: data.error || 'NIK atau kata sandi salah.' };
        }
      } catch {
        // Fallback offline
      }

      const demoUser = DEMO_SNAPSHOT.users.find((u) => u.nik === cleanNik);
      const passHash = await sha256Client(password);
      if (demoUser && DEMO_OFFLINE_PASSWORDS[cleanNik] === passHash) {
        const localToken = `offline-demo-${cleanNik}-${Date.now()}`;
        setRole(demoUser.role);
        setCurrentUser(demoUser);
        setAuthToken(localToken);
        await offlineDb.kv.put({ key: 'auth_role', value: demoUser.role });
        await offlineDb.kv.put({ key: 'auth_token', value: localToken });
        await offlineDb.kv.put({ key: 'auth_user', value: JSON.stringify(demoUser) });
        return { ok: true };
      }

      return { ok: false, error: 'NIK atau kata sandi salah.' };
    },
    [syncNow]
  );

  const logoutToAuthScreen = useCallback(
    async (options?: { skipConfirm?: boolean }) => {
      if (!options?.skipConfirm) {
        const isGuest = !currentUser || role === 'guest';
        const ok = await confirmAction({
          title: isGuest ? 'Kembali ke Halaman Login?' : 'Apakah Anda ingin keluar?',
          message: isGuest
            ? 'Apakah Anda ingin keluar dari Mode Guest dan kembali ke halaman login NIK?'
            : `Apakah Anda ingin keluar dari akun ${currentUser.name} (${currentUser.nik})?`,
          confirmLabel: isGuest ? 'Ya, Ke Login' : 'Ya, Keluar',
          cancelLabel: 'Batal',
          danger: !isGuest,
        });
        if (!ok) return;
      }
      const wasLoggedIn = Boolean(currentUser && role !== 'guest');
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } catch {
        // Abaikan jika offline
      }
      snapshotEtagRef.current = null;
      authTokenRef.current = null;
      setRole(null);
      setCurrentUser(null);
      setAuthToken(null);
      await offlineDb.kv.delete('auth_role');
      await offlineDb.kv.delete('auth_token');
      await offlineDb.kv.delete('auth_user');
      if (!options?.skipConfirm && wasLoggedIn) {
        notify({
          type: 'info',
          title: 'Berhasil Keluar Akun',
          message: 'Anda telah keluar dari akun INVORA.',
        });
      }
    },
    [confirmAction, currentUser, notify, role]
  );

  // Auto-logout jika akun staff tidak aktif selama 8 jam (1 shift kerja)
  useEffect(() => {
    if (!currentUser || role === 'guest' || !role) return;
    const IDLE_LIMIT_MS = 8 * 60 * 60 * 1000;
    let lastActive = Date.now();

    const bump = () => {
      lastActive = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));

    const timer = window.setInterval(() => {
      if (Date.now() - lastActive >= IDLE_LIMIT_MS) {
        void logoutToAuthScreen({ skipConfirm: true });
        notify({
          type: 'warning',
          title: 'Sesi Berakhir Otomatis',
          message: 'Anda dikeluarkan otomatis karena tidak ada aktivitas selama 8 jam.',
        });
      }
    }, 60_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.clearInterval(timer);
    };
  }, [currentUser, logoutToAuthScreen, notify, role]);

  const changeMyPassword = useCallback(
    async (oldPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Silakan login terlebih dahulu.' };
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        return { ok: false, error: 'Kata sandi baru minimal 8 karakter dan wajib mengandung huruf serta angka.' };
      }
      try {
        const res = await fetch('/api/profile/password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken && authToken !== 'cookie-session' ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ oldPassword, newPassword }),
        });
        const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal mengganti kata sandi.' };
        if (data.token) setAuthToken(data.token);
        const updatedUser: AppUser = { ...currentUser, must_change_password: 0 };
        setCurrentUser(updatedUser);
        await offlineDb.kv.put({ key: 'auth_user', value: JSON.stringify(updatedUser) });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Perubahan kata sandi memerlukan koneksi server.' };
      }
    },
    [authToken, currentUser]
  );

  const updateMyEmail = useCallback(
    async (email: string): Promise<{ ok: boolean; email?: string | null; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Silakan login terlebih dahulu.' };
      const trimmed = email.trim().toLowerCase();
      if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return { ok: false, error: 'Format alamat email tidak valid.' };
      }
      if (backendMode === 'offline-local' || authToken?.startsWith('offline-demo-')) {
        return {
          ok: false,
          error:
            'Mode Cache Lokal aktif (server D1 tidak terhubung). Untuk menyimpan email, jalankan backend lokal dengan "npx wrangler pages dev dist" atau akses versi production.',
        };
      }
      try {
        const res = await fetch('/api/profile/email', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken && authToken !== 'cookie-session' ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ email: trimmed }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; email?: string | null; error?: string };
        if (!res.ok) {
          return {
            ok: false,
            error:
              data.error ||
              (res.status === 404
                ? 'Endpoint server tidak ditemukan (pastikan backend Cloudflare Functions aktif).'
                : 'Gagal menyimpan email pemulihan.'),
          };
        }
        const savedEmail = data.email ?? (trimmed || null);
        const updatedUser: AppUser = { ...currentUser, email: savedEmail };
        setCurrentUser(updatedUser);
        await offlineDb.kv.put({ key: 'auth_user', value: JSON.stringify(updatedUser) });
        await offlineDb.users.update(currentUser.nik, { email: savedEmail });
        void syncNow();
        return { ok: true, email: savedEmail };
      } catch {
        return { ok: false, error: 'Tidak dapat terhubung ke server untuk menyimpan email.' };
      }
    },
    [authToken, backendMode, currentUser, syncNow]
  );

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken && authToken !== 'cookie-session' ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const getNextBonanNumber = useCallback(async (): Promise<string> => {
    if (authToken && !authToken.startsWith('offline-demo-') && navigator.onLine) {
      try {
        const res = await fetch('/api/bonan/next-number', { headers: authHeaders });
        if (res.ok) {
          const data = (await res.json()) as { noBonan?: string };
          if (data.noBonan) return data.noBonan;
        }
      } catch {
        // Fallback hitung lokal
      }
    }
    const prefix = getWibPrefix();
    let maxSeq = 0;
    for (const b of bonans) {
      if (b.no_bonan.startsWith(prefix)) {
        const seq = Number.parseInt(b.no_bonan.slice(prefix.length), 10);
        if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  }, [authHeaders, authToken, bonans]);

  const enqueueOfflineTx = useCallback(
    async (endpoint: string, payload: unknown, label: string): Promise<{ ok: boolean; error?: string }> => {
      await offlineDb.syncQueue.add({
        kind: label,
        endpoint,
        method: 'POST',
        payloadJson: JSON.stringify(payload),
        createdAt: new Date().toISOString(),
        lastError: null,
        lastAttemptAt: null,
        retryCount: 0,
      });
      await refreshPendingQueue();
      setBackendMode('offline-local');
      notify({
        type: 'warning',
        title: 'Disimpan ke Antrean Offline',
        message: `${label} disimpan secara lokal. Anda dapat melihat & update manual ke D1 di panel Antrean Offline.`,
      });
      return { ok: true };
    },
    [notify, refreshPendingQueue]
  );

  const submitBatchIn = useCallback(
    async (items: TxBatchLineInput[], notes: string): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canTransact || !currentUser) return { ok: false, error: 'Akses ditolak.' };
      const payload = { clientTxGroupId: `in-${crypto.randomUUID()}`, notes, items };
      if (!navigator.onLine) return enqueueOfflineTx('/api/transactions/in', payload, 'Goods Receipt');
      try {
        const res = await fetch('/api/transactions/in', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Transaksi Tambah gagal.' };
        await syncNow();
        return { ok: true };
      } catch {
        return enqueueOfflineTx('/api/transactions/in', payload, 'Goods Receipt');
      }
    },
    [authHeaders, currentUser, enqueueOfflineTx, permissions.canTransact, syncNow]
  );

  const submitBonan = useCallback(
    async (input: {
      noMesin: string;
      noSpk: string;
      departmentId?: string;
      departmentName?: string;
      receiverName: string;
      picName: string;
      reason: string;
      items: TxBatchLineInput[];
    }): Promise<{ ok: boolean; error?: string; noBonan?: string }> => {
      if (!permissions.canTransact || !currentUser) return { ok: false, error: 'Akses ditolak.' };
      if (!navigator.onLine) return enqueueOfflineTx('/api/transactions/bonan', input, 'Bonan');
      try {
        const res = await fetch('/api/transactions/bonan', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; noBonan?: string; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Bonan gagal disimpan.' };
        await syncNow();
        return { ok: true, noBonan: data.noBonan };
      } catch {
        return enqueueOfflineTx('/api/transactions/bonan', input, 'Bonan');
      }
    },
    [authHeaders, currentUser, enqueueOfflineTx, permissions.canTransact, syncNow]
  );

  const updateBonan = useCallback(
    async (
      noBonan: string,
      input: {
        noMesin: string;
        noSpk: string;
        departmentId?: string;
        departmentName?: string;
        receiverName: string;
        picName: string;
        reason: string;
        items: (TxBatchLineInput & { bonanItemId?: string })[];
      }
    ): Promise<{ ok: boolean; error?: string; noBonan?: string }> => {
      if (!permissions.canTransact || !currentUser) return { ok: false, error: 'Akses ditolak.' };
      if (!navigator.onLine) return { ok: false, error: 'Edit Bonan memerlukan koneksi internet untuk rekonsiliasi stok.' };
      try {
        const res = await fetch(`/api/transactions/bonan/${encodeURIComponent(noBonan)}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; noBonan?: string; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Perubahan Bonan gagal disimpan.' };
        await syncNow();
        return { ok: true, noBonan: data.noBonan ?? noBonan };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, permissions.canTransact, syncNow]
  );

  const submitMutation = useCallback(
    async (input: {
      materialId: string;
      fromRackId: string;
      fromStorlocId: string;
      toRackId: string;
      toStorlocId: string;
      plantCode: string;
      qty: number;
      reason: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canMutate || !currentUser) return { ok: false, error: 'Akses ditolak.' };
      try {
        const res = await fetch('/api/transactions/mutation', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Mutasi gagal disimpan.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, permissions.canMutate, syncNow]
  );

  const submitReturn = useCallback(
    async (input: { noBonan: string; reason: string; items: TxBatchLineInput[] }): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canTransact || !currentUser) return { ok: false, error: 'Akses ditolak.' };
      try {
        const res = await fetch('/api/transactions/return', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Return gagal disimpan.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, permissions.canTransact, syncNow]
  );

  const submitBatchAdjust = useCallback(
    async (items: TxBatchLineInput[], notes: string): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canAdjust || !currentUser) {
        return { ok: false, error: 'Hanya Admin atau Pengawas yang boleh melakukan ADJUST.' };
      }
      try {
        const res = await fetch('/api/transactions/adjust', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ items, notes }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Adjust gagal disimpan.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, permissions.canAdjust, syncNow]
  );

  const editStockCard = useCallback(
    async (
      stockId: string,
      input: { rackId: string; storlocId: string; plantCode: string; qty: number; reason: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser || (pageAccess.binloc !== 'full' && pageAccess.transactions !== 'full')) {
        return { ok: false, error: 'Akun Anda tidak memiliki akses penuh untuk mengedit kartu stok.' };
      }
      try {
        const res = await fetch(`/api/stocks/${stockId}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menyimpan perubahan kartu stok.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, pageAccess.binloc, pageAccess.transactions, syncNow]
  );

  const deleteStockCard = useCallback(
    async (stockId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'pengawas')) {
        return { ok: false, error: 'Hanya Admin atau Pengawas yang dapat menghapus stok jalur.' };
      }
      try {
        const res = await fetch(`/api/stocks/${stockId}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menghapus stok jalur.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, currentUser, syncNow]
  );

  const undoTransaction = useCallback(
    async (txId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canUndo) return { ok: false, error: 'Hanya Admin atau Pengawas yang boleh melakukan Undo.' };
      try {
        const res = await fetch(`/api/transactions/${txId}/undo`, { method: 'POST', headers: authHeaders });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal Undo transaksi.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, permissions.canUndo, syncNow]
  );

  const saveHandoverStatuses = useCallback(
    async (
      updates: { id: string; status: HandoverStatus; handoverDate?: string | null }[],
      handoverDate?: string | null
    ): Promise<{ ok: boolean; updated?: number; error?: string }> => {
      if (pageAccess.handover !== 'full' || !currentUser) {
        return { ok: false, error: 'Anda tidak memiliki izin Full Akses pada Data Penyerahan.' };
      }
      try {
        const res = await fetch('/api/handover/statuses', {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({ updates, handoverDate: handoverDate ?? null }),
        });
        const data = (await res.json()) as { ok?: boolean; updated?: number; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menyimpan Data Penyerahan.' };
        await syncNow();
        return { ok: true, updated: data.updated ?? updates.length };
      } catch {
        return { ok: false, error: 'Gagal terhubung ke server D1.' };
      }
    },
    [authHeaders, currentUser, pageAccess.handover, syncNow]
  );

  const createLabelsBatch = useCallback(
    async (input: CreateLabelBatchInput): Promise<{ ok: boolean; error?: string; labels?: MaterialLabel[] }> => {
      if (!permissions.canCreateMasterOrLabel) return { ok: false, error: 'Mode Guest tidak dapat mencetak label.' };
      try {
        const res = await fetch('/api/labels/batch', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; labels?: MaterialLabel[] };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal membuat label.' };
        await syncNow();
        return { ok: true, labels: data.labels };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, permissions.canCreateMasterOrLabel, syncNow]
  );

  const deleteLabel = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canCreateMasterOrLabel) return { ok: false, error: 'Mode Guest tidak dapat menghapus label.' };
      try {
        const res = await fetch(`/api/labels/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menghapus label.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, permissions.canCreateMasterOrLabel, syncNow]
  );

  const bulkDeleteLabels = useCallback(
    async (ids: string[]): Promise<{ ok: boolean; deletedCount?: number; error?: string }> => {
      if (!permissions.canCreateMasterOrLabel) return { ok: false, error: 'Mode Guest tidak dapat menghapus label.' };
      try {
        const res = await fetch('/api/labels/bulk-delete', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ ids }),
        });
        const data = (await res.json()) as { ok?: boolean; deletedCount?: number; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menghapus label terpilih.' };
        await syncNow();
        return { ok: true, deletedCount: data.deletedCount };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server D1.' };
      }
    },
    [authHeaders, permissions.canCreateMasterOrLabel, syncNow]
  );

  // Generic helper untuk call Database API
  const callDbPost = useCallback(
    async (
      endpoint: string,
      payload: unknown
    ): Promise<{ ok: boolean; error?: string; inserted?: number; skipped?: number }> => {
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: authHeaders, body: JSON.stringify(payload) });
        const data = (await res.json()) as { ok?: boolean; error?: string; inserted?: number; skipped?: number };
        if (!res.ok) return { ok: false, error: data.error || 'Operasi database gagal.' };
        await syncNow();
        return { ok: true, inserted: data.inserted, skipped: data.skipped };
      } catch {
        return { ok: false, error: 'Gagal terhubung ke server D1.' };
      }
    },
    [authHeaders, syncNow]
  );

  const callDbPut = useCallback(
    async (endpoint: string, payload: unknown): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(endpoint, { method: 'PUT', headers: authHeaders, body: JSON.stringify(payload) });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal memperbarui data.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal terhubung ke server D1.' };
      }
    },
    [authHeaders, syncNow]
  );

  const callDbDelete = useCallback(
    async (endpoint: string): Promise<{ ok: boolean; error?: string }> => {
      if (!permissions.canDelete) return { ok: false, error: 'Hanya Admin atau Pengawas yang boleh menghapus data.' };
      try {
        const res = await fetch(endpoint, { method: 'DELETE', headers: authHeaders });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menghapus data.' };
        await syncNow();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal terhubung ke server D1.' };
      }
    },
    [authHeaders, permissions.canDelete, syncNow]
  );

  const addMaterial = useCallback(
    (
      input: Omit<Material, 'id' | 'is_active' | 'plant_code' | 'default_storloc_id'> & {
        plant_code?: string;
        default_storloc_id?: string;
      }
    ) => callDbPost('/api/db/materials', input),
    [callDbPost]
  );
  const updateMaterial = useCallback(
    (
      id: string,
      input: Omit<Material, 'id' | 'is_active' | 'plant_code' | 'default_storloc_id'> & {
        plant_code?: string;
        default_storloc_id?: string;
      }
    ) => callDbPut(`/api/db/materials/${id}`, input),
    [callDbPut]
  );
  const importMaterials = useCallback(
    (rows: Partial<Material>[]) => callDbPost('/api/db/materials/import', { rows }),
    [callDbPost]
  );
  const deleteMaterial = useCallback((id: string) => callDbDelete(`/api/db/materials/${id}`), [callDbDelete]);

  const addRack = useCallback(
    (input: { rack_name: string; level: string; storloc_id?: string }) => {
      if (!RACK_LEVELS.includes(input.level as (typeof RACK_LEVELS)[number])) {
        return Promise.resolve({ ok: false, error: 'Level harus dipilih dari Level 1 sampai Level 6.' });
      }
      return callDbPost('/api/db/racks', input);
    },
    [callDbPost]
  );
  const updateRack = useCallback(
    (id: string, input: { rack_name: string; level: string; storloc_id?: string }) => {
      if (!RACK_LEVELS.includes(input.level as (typeof RACK_LEVELS)[number])) {
        return Promise.resolve({ ok: false, error: 'Level harus dipilih dari Level 1 sampai Level 6.' });
      }
      return callDbPut(`/api/db/racks/${id}`, input);
    },
    [callDbPut]
  );
  const importRacks = useCallback(
    (rows: { rack_name?: string; level?: string; storloc_id?: string }[]) =>
      callDbPost('/api/db/racks/import', { rows }),
    [callDbPost]
  );
  const deleteRack = useCallback((id: string) => callDbDelete(`/api/db/racks/${id}`), [callDbDelete]);

  const addPlant = useCallback((input: Plant) => callDbPost('/api/db/plants', input), [callDbPost]);
  const updatePlant = useCallback(
    (code: string, input: { code?: string; name: string; color: string }) => callDbPut(`/api/db/plants/${encodeURIComponent(code)}`, input),
    [callDbPut]
  );
  const importPlants = useCallback(
    (rows: Partial<Plant>[]) => callDbPost('/api/db/plants/import', { rows }),
    [callDbPost]
  );
  const deletePlant = useCallback((code: string) => callDbDelete(`/api/db/plants/${encodeURIComponent(code)}`), [callDbDelete]);

  const addStorloc = useCallback((input: Omit<StorLoc, 'id'>) => callDbPost('/api/db/storlocs', input), [callDbPost]);
  const updateStorloc = useCallback(
    (id: string, input: Omit<StorLoc, 'id'>) => callDbPut(`/api/db/storlocs/${id}`, input),
    [callDbPut]
  );
  const importStorlocs = useCallback(
    (rows: Partial<StorLoc>[]) => callDbPost('/api/db/storlocs/import', { rows }),
    [callDbPost]
  );
  const deleteStorloc = useCallback((id: string) => callDbDelete(`/api/db/storlocs/${id}`), [callDbDelete]);

  const addCategory = useCallback(
    (name: string, color?: string) => callDbPost('/api/db/categories', { name, color }),
    [callDbPost]
  );
  const updateCategory = useCallback(
    (id: string, name: string, color?: string) => callDbPut(`/api/db/categories/${id}`, { name, color }),
    [callDbPut]
  );
  const importCategories = useCallback(
    (rows: { name?: string; color?: string }[]) => callDbPost('/api/db/categories/import', { rows }),
    [callDbPost]
  );
  const deleteCategory = useCallback((id: string) => callDbDelete(`/api/db/categories/${id}`), [callDbDelete]);

  const addDepartment = useCallback((name: string) => callDbPost('/api/db/departments', { name }), [callDbPost]);
  const updateDepartment = useCallback(
    (id: string, name: string) => callDbPut(`/api/db/departments/${id}`, { name }),
    [callDbPut]
  );
  const importDepartments = useCallback(
    (rows: { name?: string }[]) => callDbPost('/api/db/departments/import', { rows }),
    [callDbPost]
  );
  const deleteDepartment = useCallback((id: string) => callDbDelete(`/api/db/departments/${id}`), [callDbDelete]);

  const addUser = useCallback(
    (input: { nik: string; name: string; role: StaffRole; email?: string; password: string; page_permissions?: PagePermissions }) =>
      callDbPost('/api/db/users', input),
    [callDbPost]
  );
  const updateUser = useCallback(
    (nik: string, input: { name: string; role: StaffRole; email?: string; password?: string; page_permissions?: PagePermissions }) =>
      callDbPut(`/api/db/users/${encodeURIComponent(nik)}`, input),
    [callDbPut]
  );
  const importUsers = useCallback(
    (rows: { nik?: string; name?: string; role?: string; password?: string }[]) =>
      callDbPost('/api/db/users/import', { rows }),
    [callDbPost]
  );
  const deleteUser = useCallback((nik: string) => callDbDelete(`/api/db/users/${encodeURIComponent(nik)}`), [callDbDelete]);

  const bulkDeleteDatabase = useCallback(
    async (
      entity: 'materials' | 'racks' | 'plants' | 'storlocs' | 'categories' | 'departments' | 'users',
      ids: string[]
    ): Promise<{ ok: boolean; deletedCount?: number; error?: string }> => {
      if (!permissions.canDelete) return { ok: false, error: 'Hanya Admin atau Pengawas yang boleh menghapus data.' };
      try {
        const res = await fetch(`/api/db/${entity}/bulk-delete`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ ids }),
        });
        const data = (await res.json()) as { ok?: boolean; deletedCount?: number; error?: string };
        if (!res.ok) return { ok: false, error: data.error || 'Gagal menghapus data terpilih.' };
        await syncNow();
        return { ok: true, deletedCount: data.deletedCount };
      } catch {
        return { ok: false, error: 'Gagal terhubung ke server D1.' };
      }
    },
    [authHeaders, permissions.canDelete, syncNow]
  );

  const getMaterialTotalStock = useCallback(
    (materialId: string) => stocks.reduce((sum, s) => (s.material_id === materialId ? sum + s.qty : sum), 0),
    [stocks]
  );

  const getMaterialStockHealth = useCallback(
    (materialId: string): StockHealthStatus => {
      const mat = materials.find((m) => m.id === materialId);
      const total = getMaterialTotalStock(materialId);
      if (total <= 0) return 'habis';
      if (mat && mat.min_stock !== null && mat.min_stock !== undefined && total <= mat.min_stock) return 'menipis';
      if (mat && mat.max_stock !== null && mat.max_stock !== undefined && total > mat.max_stock) return 'overstock';
      return 'aman';
    },
    [getMaterialTotalStock, materials]
  );

  const getMaterialStockRows = useCallback(
    (materialId: string) => {
      return stocks
        .filter((s) => s.material_id === materialId)
        .map((stock) => ({
          stock,
          rack: racks.find((r) => r.id === stock.rack_id),
          storloc: storlocs.find((sl) => sl.id === stock.storloc_id),
        }))
        .sort((a, b) => (a.rack?.code ?? '').localeCompare(b.rack?.code ?? ''));
    },
    [racks, stocks, storlocs]
  );

  const getMaterialJalurStocks = useCallback(
    (materialId: string) => {
      const grouped = new Map<
        string,
        {
          key: string;
          storlocId: string;
          storloc?: StorLoc;
          plantCode: string;
          plant?: Plant;
          totalQty: number;
          racks: { rack?: Rack; qty: number }[];
        }
      >();

      for (const stock of stocks) {
        if (stock.material_id !== materialId) continue;
        const pCode = (stock.plant_code || '').toUpperCase();
        const key = `${stock.storloc_id}::${pCode}`;
        const existing = grouped.get(key) ?? {
          key,
          storlocId: stock.storloc_id,
          storloc: storlocs.find((sl) => sl.id === stock.storloc_id),
          plantCode: pCode,
          plant: plants.find((p) => p.code.toUpperCase() === pCode),
          totalQty: 0,
          racks: [],
        };
        existing.totalQty += stock.qty;
        existing.racks.push({
          rack: racks.find((r) => r.id === stock.rack_id),
          qty: stock.qty,
        });
        grouped.set(key, existing);
      }

      return Array.from(grouped.values()).sort((a, b) =>
        a.plantCode === b.plantCode
          ? (a.storloc?.code ?? '').localeCompare(b.storloc?.code ?? '')
          : a.plantCode.localeCompare(b.plantCode)
      );
    },
    [plants, racks, stocks, storlocs]
  );

  const getRackContents = useCallback(
    (rackId: string): { material: Material; stock: StockRecord; storloc?: StorLoc }[] => {
      const items: { material: Material; stock: StockRecord; storloc?: StorLoc }[] = [];
      for (const stock of stocks) {
        if (stock.rack_id !== rackId || stock.qty <= 0) continue;
        const material = materials.find((m) => m.id === stock.material_id);
        if (!material) continue;
        const storloc = storlocs.find((sl) => sl.id === stock.storloc_id);
        items.push({ material, stock, storloc });
      }
      return items.sort((a, b) => a.material.code.localeCompare(b.material.code));
    },
    [materials, stocks, storlocs]
  );

  const lowStockAlerts = useMemo<MaterialAlert[]>(() => {
    const alerts: MaterialAlert[] = [];
    for (const material of materials) {
      if (material.min_stock === null || material.min_stock === undefined) continue;
      const totalQty = getMaterialTotalStock(material.id);
      if (totalQty <= 0) alerts.push({ material, totalQty, status: 'habis' });
      else if (totalQty <= material.min_stock) alerts.push({ material, totalQty, status: 'menipis' });
    }
    return alerts.sort((a, b) => (a.status === b.status ? a.totalQty - b.totalQty : a.status === 'habis' ? -1 : 1));
  }, [getMaterialTotalStock, materials]);

  const overstockAlerts = useMemo<MaterialAlert[]>(() => {
    const alerts: MaterialAlert[] = [];
    for (const material of materials) {
      if (material.max_stock === null || material.max_stock === undefined) continue;
      const totalQty = getMaterialTotalStock(material.id);
      if (totalQty > material.max_stock) {
        alerts.push({ material, totalQty, status: 'overstock' });
      }
    }
    return alerts.sort((a, b) => b.totalQty - a.totalQty);
  }, [getMaterialTotalStock, materials]);

  const recordRecentSearch = useCallback(async (query: string, materialId?: string) => {
    const clean = query.trim();
    if (!clean) return;
    await offlineDb.recentSearches.put({
      id: materialId ? `mat:${materialId}` : `q:${clean.toLowerCase()}`,
      query: clean,
      materialId,
      searchedAt: new Date().toISOString(),
    });
    setRecentSearches(await offlineDb.recentSearches.orderBy('searchedAt').reverse().limit(8).toArray());
  }, []);

  const toggleFavorite = useCallback(async (materialId: string) => {
    const exists = await offlineDb.favorites.get(materialId);
    if (exists) await offlineDb.favorites.delete(materialId);
    else await offlineDb.favorites.put({ materialId, addedAt: new Date().toISOString() });
    const fav = await offlineDb.favorites.toArray();
    setFavoriteIds(fav.map((f) => f.materialId));
  }, []);

  const parseScanPayload = useCallback(
    async (rawText: string): Promise<ScanResult> => {
      const raw = rawText.trim();
      if (!raw) return { kind: 'not_found', raw };

      if (raw.toUpperCase().startsWith('INVORA:RACK:')) {
        const rackCode = raw.slice('INVORA:RACK:'.length).trim().toUpperCase();
        const rack = racks.find((r) => r.code.toUpperCase() === rackCode || r.qr_code.toUpperCase() === raw.toUpperCase());
        if (rack) return { kind: 'rack', rack, items: getRackContents(rack.id) };
      }

      if (raw.toUpperCase().startsWith('INVORA:LBL:')) {
        const token = raw.toUpperCase();
        const localLbl = labels.find((l) => l.qr_token.toUpperCase() === token);
        if (localLbl) return { kind: 'label', label: localLbl };
        if (navigator.onLine) {
          try {
            const res = await fetch(`/api/labels/${encodeURIComponent(token)}`);
            if (res.ok) {
              const data = (await res.json()) as { label?: MaterialLabel };
              if (data.label) return { kind: 'label', label: data.label };
            }
          } catch {
            // Abaikan
          }
        }
      }

      if (raw.toUpperCase().startsWith('INVORA:ITEM:')) {
        const matCode = raw.slice('INVORA:ITEM:'.length).trim().toUpperCase();
        const material = materials.find((m) => m.code.toUpperCase() === matCode);
        if (material) return { kind: 'material', material };
      }

      const directRack = racks.find((r) => r.code.toUpperCase() === raw.toUpperCase());
      if (directRack) return { kind: 'rack', rack: directRack, items: getRackContents(directRack.id) };

      const directMaterial = materials.find((m) => m.code.toUpperCase() === raw.toUpperCase());
      if (directMaterial) return { kind: 'material', material: directMaterial };

      return { kind: 'not_found', raw };
    },
    [getRackContents, labels, materials, racks]
  );

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        company: 'Dellifood Sentosa Corpindo',
        system: 'INVORA',
        plants,
        storlocs,
        categories,
        departments,
        racks,
        materials,
        stocks,
        bonans,
        transactions,
        labels,
        auditLogs,
      },
      null,
      2
    );
  }, [auditLogs, bonans, categories, departments, labels, materials, plants, racks, stocks, storlocs, transactions]);

  const value: InvoraContextValue = {
    isReady,
    role,
    currentUser,
    authToken,
    permissions,
    pageAccess,
    theme,
    toggleTheme,
    toasts,
    notify,
    dismissToast,
    pauseToast,
    resumeToast,
    confirmAction,
    isOnline,
    isSyncing,
    pendingSyncCount,
    pendingSyncItems,
    backendMode,
    lastSyncAt,
    users,
    plants,
    storlocs,
    categories,
    departments,
    racks,
    materials,
    stocks,
    bonans,
    transactions,
    labels,
    auditLogs,
    recentSearches,
    favoriteIds,
    lowStockAlerts,
    overstockAlerts,
    getMaterialTotalStock,
    getMaterialStockHealth,
    getMaterialStockRows,
    getMaterialJalurStocks,
    getRackContents,
    enterGuestMode,
    loginByNik,
    logoutToAuthScreen,
    changeMyPassword,
    updateMyEmail,
    syncNow: () => syncNow(),
    syncQueueItemById,
    syncAllQueue,
    deleteQueueItem,
    getNextBonanNumber,
    submitBatchIn,
    submitBonan,
    updateBonan,
    submitMutation,
    submitReturn,
    submitBatchAdjust,
    editStockCard,
    deleteStockCard,
    undoTransaction,
    saveHandoverStatuses,
    createLabelsBatch,
    deleteLabel,
    bulkDeleteLabels,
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
    recordRecentSearch,
    toggleFavorite,
    parseScanPayload,
    exportBackupJson,
  };

  return (
    <InvoraContext.Provider value={value}>
      {children}
      <ClayConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? 'Konfirmasi Aksi'}
        message={confirmState?.message ?? 'Apakah Anda yakin ingin melanjutkan aksi ini?'}
        confirmLabel={confirmState?.confirmLabel ?? 'Ya, Lanjutkan'}
        cancelLabel={confirmState?.cancelLabel ?? 'Batal'}
        danger={confirmState?.danger ?? false}
        onConfirm={() => handleResolveConfirm(true)}
        onCancel={() => handleResolveConfirm(false)}
      />
    </InvoraContext.Provider>
  );
};

export function useInvora(): InvoraContextValue {
  const ctx = useContext(InvoraContext);
  if (!ctx) throw new Error('useInvora harus dipakai di dalam InvoraProvider');
  return ctx;
}
